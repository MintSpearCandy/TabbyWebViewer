/** Certificate-warning interstitial regression:
 *  1. self-signed HTTPS server on 9313 (cert generated into test-env/certs)
 *  2. navigate the active webviewer pane to it → assert the WARNING UI
 *     (title/body/host, docked view) instead of the generic error page
 *  3. click 仍要访问（不安全） → page loads (in-memory host exception)
 *  4. plain https (example.com) still loads — the always-installed verify
 *     proc's -3 passthrough keeps Chromium's verdict for other hosts
 *  Run on the wv instance (zh-CN): strings asserted in Chinese. */
const { execFileSync } = require('child_process')
const https = require('https')
const fs = require('fs')
const path = require('path')

const PORT = process.env.CDP_PORT || 9232
const SITE = 9313
const RUN = Date.now()
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const check = (ok, label, extra = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' — ' + extra : ''}`)
    ok || failed++
}

async function main () {
    // --- 1. self-signed cert + https server --------------------------------
    const certDir = path.resolve(__dirname, '..', 'test-env', 'certs')
    fs.mkdirSync(certDir, { recursive: true })
    const key = path.join(certDir, 'key.pem')
    const crt = path.join(certDir, 'cert.pem')
    if (!fs.existsSync(crt)) {
        execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-keyout', key, '-out', crt,
            '-days', '2', '-nodes', '-subj', '/CN=127.0.0.1',
            '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' })
        console.log('self-signed cert generated')
    }
    const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(`<html><title>CERT-OK-${RUN}</title><body><h1 id=marker>CERT-OK-${RUN}</h1></body></html>`)
    })
    await new Promise(r => server.listen(SITE, '127.0.0.1', r))
    console.log(`https site on 127.0.0.1:${SITE}`)

    // --- connect ------------------------------------------------------------
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    const main = targets.filter(t => t.type === 'page').find(t => t.url.includes('index'))
    if (!main) { throw new Error('main window target not found') }
    const ws = new WebSocket(main.webSocketDebuggerUrl)
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
    let id = 0
    const pend = new Map()
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id !== undefined && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
    const evaluate = async ex => (await new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: ex, returnByValue: true } })) })).result?.result?.value

    // ensure a webviewer pane is the active tab (activate a tab-body with one)
    await evaluate(`(() => { const bodies = [...document.querySelectorAll('tab-body')]; const i = bodies.findIndex(b => b.querySelector('webviewer-tab') && !b.querySelector('split-tab-spanner')); if (i >= 0) [...document.querySelectorAll('tab-header')][i]?.click(); return i })()`)
    await sleep(700)
    const pane = await evaluate(`(() => { const p = window.__wvp ? window.__wvp() : [...document.querySelectorAll('webviewer-tab')].find(t => { const b = t.getBoundingClientRect(); return b.x > -100 }); return p ? 'ok' : 'none' })()`)
    if (pane !== 'ok') { throw new Error('no visible webviewer pane — run recorderShot.js first') }

    // --- 2. navigate to the self-signed site → warning UI -------------------
    await evaluate(`(() => {
        const p = window.__wvp ? window.__wvp() : [...document.querySelectorAll('webviewer-tab')].find(t => { const b = t.getBoundingClientRect(); return b.x > -100 })
        const el = p.querySelector('.webviewer-address')
        el.value = 'https://127.0.0.1:${SITE}/?run${RUN}'
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        return 'nav'
    })()`)
    let warn = null
    for (let i = 0; i < 14 && !warn; i++) {
        await sleep(700)
        warn = JSON.parse(await evaluate(`(() => {
            const p = window.__wvp ? window.__wvp() : [...document.querySelectorAll('webviewer-tab')].find(t => { const b = t.getBoundingClientRect(); return b.x > -100 })
            const w = p?.querySelector('.cert-warning')
            if (!w) return null
            return JSON.stringify({
                title: w.querySelector('h5')?.textContent.trim(),
                host: [...w.querySelectorAll('strong')].map(s => s.textContent.trim()).join(','),
                body: w.textContent.includes('攻击者'),
                proceed: [...w.querySelectorAll('button')].some(b => b.textContent.includes('仍要访问')),
            })
        })()`))
    }
    check(!!warn && warn.title === '您的连接不是私密连接', 'certificate warning interstitial shown (zh title)', JSON.stringify(warn))
    check(!!warn && warn.host === '127.0.0.1', 'warning names the failing host', warn ? warn.host : '')
    check(!!warn && warn.body && warn.proceed, 'warning body + proceed button present')

    // the native view must be parked (DOM shows above it)
    const parked = await evaluate(`(() => {
        const r = require('@electron/remote')
        const win = r.getCurrentWindow()
        const v = win.contentView.children.map(c => c.webContents).find(w => (w.getURL() || '').includes('127.0.0.1:${SITE}'))
        if (!v) return 'no-view'
        const parent = win.contentView.children.find(c => c.webContents === v)
        const b = parent.getBounds()
        return JSON.stringify({ x: Math.round(b.x) })
    })()`)
    check(parked !== 'no-view' && JSON.parse(parked).x < -500, 'native view parked while the warning shows', parked)

    // --- 3. proceed anyway → page loads -------------------------------------
    await evaluate(`(() => {
        const p = window.__wvp ? window.__wvp() : [...document.querySelectorAll('webviewer-tab')].find(t => { const b = t.getBoundingClientRect(); return b.x > -100 })
        const btn = [...p.querySelectorAll('.cert-warning button')].find(b => b.textContent.includes('仍要访问'))
        btn?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        return btn ? 'clicked' : 'no-btn'
    })()`)
    let titleOk = false
    for (let i = 0; i < 14 && !titleOk; i++) {
        await sleep(700)
        titleOk = await evaluate(`(() => {
            const r = require('@electron/remote')
            const win = r.getCurrentWindow()
            const w = win.contentView.children.map(c => c.webContents).find(w => (w.getURL() || '').startsWith('https://127.0.0.1:${SITE}'))
            return !!w && w.getTitle().includes('CERT-OK-${RUN}')
        })()`)
    }
    check(titleOk, 'proceed anyway loads the page (host exception)')

    // warning gone + view back on screen
    const after = JSON.parse(await evaluate(`(() => {
        const p = window.__wvp ? window.__wvp() : [...document.querySelectorAll('webviewer-tab')].find(t => { const b = t.getBoundingClientRect(); return b.x > -100 })
        const r = require('@electron/remote')
        const win = r.getCurrentWindow()
        const parent = win.contentView.children.find(c => (c.webContents.getURL() || '').startsWith('https://127.0.0.1:${SITE}'))
        const b = parent ? parent.getBounds() : null
        return JSON.stringify({ warnGone: !p.querySelector('.cert-warning'), viewX: b ? Math.round(b.x) : null })
    })()`))
    check(after.warnGone && after.viewX !== null && after.viewX > -100, 'warning gone, view restored on screen', JSON.stringify(after))

    // --- 4. plain https unaffected ------------------------------------------
    await evaluate(`(() => {
        const p = window.__wvp ? window.__wvp() : [...document.querySelectorAll('webviewer-tab')].find(t => { const b = t.getBoundingClientRect(); return b.x > -100 })
        const el = p.querySelector('.webviewer-address')
        el.value = 'https://example.com/?certtest${RUN}'
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        return 'nav'
    })()`)
    let normalOk = false
    for (let i = 0; i < 14 && !normalOk; i++) {
        await sleep(700)
        normalOk = await evaluate(`(() => {
            const r = require('@electron/remote')
            const win = r.getCurrentWindow()
            const w = win.contentView.children.map(c => c.webContents).find(w => (w.getURL() || '').includes('example.com/?certtest${RUN}'))
            return !!w && w.getTitle().includes('Example')
        })()`)
    }
    check(normalOk, 'normal https still loads (verify-proc passthrough intact)')

    ws.close()
    server.close()
    console.log(failed ? `${failed} CHECK(S) FAILED` : 'ALL CHECKS PASSED')
    process.exitCode = failed ? 1 : 0
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
