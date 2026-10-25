/** Reproduce: with profile disableDynamicTitle: true, the webviewer tab
 *  still shows the DYNAMIC page title (expect the static one). Launches the
 *  profile via the panel click, waits for example.com ("Example Domain"),
 *  then reads the tab-header text + the tab instance state. */
const PORT = process.env.CDP_PORT || 9232
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main () {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    const main = targets.filter(t => t.type === 'page').find(t => t.url.includes('index'))
    const ws = new WebSocket(main.webSocketDebuggerUrl)
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
    let id = 0
    const pend = new Map()
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id !== undefined && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
    const evaluate = async ex => (await new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: ex, returnByValue: true } })) })).result?.result?.value

    const clicked = await evaluate(`(() => {
        const rows = [...document.querySelectorAll('profile-tree .action')]
        for (const b of rows) {
            const row = b.closest('.d-flex')?.parentElement || b.closest('div')
            if (row && row.textContent.includes('WV Panel Test')) { b.click(); return 'clicked' }
        }
        return 'not-found'
    })()`)
    console.log('launch:', clicked)
    if (clicked !== 'clicked') { throw new Error('profile row not found') }

    // wait for the page to load and its title to arrive
    await sleep(6000)
    const state = JSON.parse(await evaluate(`(() => {
        const headers = [...document.querySelectorAll('tab-header')]
        const newIdx = headers.length - 1
        const r = require('@electron/remote')
        const views = r.getCurrentWindow().contentView.children
            .map(v => v.webContents).filter(w => (w.getURL() || '').includes('example.com'))
        return JSON.stringify({
            headerText: headers[newIdx]?.textContent.trim().slice(0, 40),
            activeIdx: headers.findIndex(h => h.classList.contains('active')),
            pageTitles: views.map(w => w.getTitle().slice(0, 40)),
        })
    })()`))
    console.log('new tab header:', JSON.stringify(state.headerText))
    console.log('page titles in views:', JSON.stringify(state.pageTitles))
    const dyn = (state.headerText || '').includes('Example Domain')
    console.log(dyn ? 'BUG REPRODUCED — dynamic page title shown despite disableDynamicTitle' : 'no dynamic title (static)')
    ws.close()
    process.exitCode = dyn ? 2 : 0
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
