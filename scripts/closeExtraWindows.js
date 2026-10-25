/** Close extra Tabby main windows that the restored session brought up
 *  (multiple index targets make 'first match' land on the empty window).
 *
 *  A window counts as EXTRA only after its webviewer panes had time to
 *  restore: session recovery is async, and closing a pane-less-looking MAIN
 *  window mid-restore QUIT the whole app (only window closed → exit) — this
 *  exact self-kill happened when the session grew to 14+ tabs. Poll each
 *  window for a pane (up to 15s) before deciding; skip single-window
 *  sessions entirely (nothing to dedupe, all risk no gain). */
const PORT = process.env.CDP_PORT || 9231
const WAIT_MS = 15000

async function main () {
    const list = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json())
        .filter(t => t.type === 'page' && t.url.includes('index'))
    let mains = await list()
    console.log(`main-window targets: ${mains.length}`)
    if (mains.length <= 1) {
        console.log('single window — nothing to dedupe')
        return
    }
    const hasPane = {}
    for (const t of mains) { hasPane[t.id] = false }
    const deadline = Date.now() + WAIT_MS
    while (Date.now() < deadline) {
        for (const t of await list()) {
            if (hasPane[t.id] !== false) { continue }
            const ws = new WebSocket(t.webSocketDebuggerUrl)
            try {
                await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
                const reply = await new Promise(r => {
                    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id === 1) r(m) })
                    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `!!document.querySelector('webviewer-tab')`, returnByValue: true } }))
                })
                if (reply.result?.result?.value) { hasPane[t.id] = true }
            } catch { /* window not ready yet */ }
            ws.close()
        }
        if (Object.values(hasPane).some(v => v) || (await list()).length <= 1) { break }
        await new Promise(r => setTimeout(r, 1000))
    }
    for (const t of await list()) {
        if (hasPane[t.id] !== false) {
            console.log(`  ${t.url.slice(0, 60)} → keep`)
            continue
        }
        const ws = new WebSocket(t.webSocketDebuggerUrl)
        await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
        await new Promise(r => {
            ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id === 2) r(m) })
            ws.send(JSON.stringify({ id: 2, method: 'Runtime.evaluate', params: { expression: `require('@electron/remote').getCurrentWindow().close()`, returnByValue: true } }))
        })
        console.log(`  ${t.url.slice(0, 60)} → closed (no pane after ${WAIT_MS}ms)`)
        await new Promise(r => setTimeout(r, 300))
        ws.close()
    }
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
