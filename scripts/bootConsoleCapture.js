/** Capture renderer console from instance startup: plugin discovery/loading
 *  lines + any bootstrapping errors. Run right after starting the instance. */
const PORT = process.env.CDP_PORT || 9232
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main () {
    // wait for CDP
    for (let i = 0; i < 30; i++) {
        try {
            await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
            break
        } catch { await sleep(1000) }
    }
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    const main = targets.filter(t => t.type === 'page').find(t => t.url.includes('index'))
    if (!main) { throw new Error('main target not found') }
    const ws = new WebSocket(main.webSocketDebuggerUrl)
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
    let id = 0
    const pend = new Map()
    const log = []
    ws.addEventListener('message', ev => {
        const m = JSON.parse(ev.data)
        if (m.id !== undefined && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return }
        if (m.method === 'Runtime.consoleAPICalled') {
            const text = m.params.args.map(a => a.value ?? a.description ?? '').join(' ')
            log.push(`[${m.params.type}] ${text.slice(0, 260)}`)
        }
        if (m.method === 'Runtime.exceptionThrown') {
            const d = m.params.exceptionDetails
            log.push(`[EXCEPTION] ${(d.exception?.description || d.text || '').split('\n').slice(0, 6).join(' | ').slice(0, 400)}`)
        }
    })
    const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
    const evaluate = async ex => (await send('Runtime.evaluate', { expression: ex, returnByValue: true })).result?.result?.value
    await send('Runtime.enable')
    // plugin state now (post-boot, attach is late but exceptions may still flow)
    await sleep(2500)
    const mods = await evaluate(`JSON.stringify((window.pluginModules || []).map(m => m.pluginName))`)
    console.log('pluginModules:', mods)
    // trigger a fresh require of our dist to surface any throw NOW
    const req = await evaluate(`(() => {
        try {
            const path = require('path')
            const dir = require('@electron/remote').app.getPath('userData') + '/plugins/node_modules/tabby-webviewer/dist/index.js'
            delete require.cache[require.resolve(dir)]
            require(dir)
            return 'require ok'
        } catch (e) {
            return 'THREW: ' + (e && e.stack ? e.stack.split('\\n').slice(0, 5).join(' | ') : e)
        }
    })()`)
    console.log('manual require:', req)
    console.log(`--- captured ${log.length} events (webviewer/boot related) ---`)
    for (const l of log) {
        if (/webviewer|bootstrap|error|Loading|Found|Starting/i.test(l)) { console.log('  ' + l) }
    }
    ws.close()
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
