/** Verify the zh-CN i18n + full-row URL layout:
 *  1. profiles tree shows the builtin "Web浏览器" entry
 *  2. settings sidebar shows the "Web浏览器" plugin page (zh title)
 *  3. plugin settings page: zh labels
 *  4. profile edit modal: URL input on its own full row below the
 *     description + zh labels
 *  NOTE: every step is a separate synchronous evaluate (async IIFE returns
 *  serialize to {} without awaitPromise — tabby-debug skill §3). */
const PORT = process.env.CDP_PORT || 9232
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const check = (ok, label, extra = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${extra ? ' — ' + extra : ''}`)
    ok || failed++
}

async function main () {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    const main = targets.filter(t => t.type === 'page').find(t => t.url.includes('index'))
    const ws = new WebSocket(main.webSocketDebuggerUrl)
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
    let id = 0
    const pend = new Map()
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id !== undefined && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
    const evaluate = async ex => (await new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: ex, returnByValue: true } })) })).result?.result?.value

    // 1. tree entry (poll for plugin+locale readiness)
    let treeZh = false
    for (let i = 0; i < 20 && !treeZh; i++) {
        await sleep(1000)
        treeZh = await evaluate(`[...document.querySelectorAll('profile-tree span')].some(s => s.textContent.trim() === 'Web浏览器')`)
    }
    check(treeZh, 'profiles tree: builtin entry shows Web浏览器')

    // 2+3. open settings (gear), check sidebar + our page labels
    await evaluate(`(() => { const gear = [...document.querySelectorAll('.tab-bar button')].find(b => (b.innerHTML || '').includes('M255.1 512c-56.05')); gear?.click(); return !!gear })()`)
    await sleep(1500)
    const navOk = await evaluate(`(() => { const navs = [...document.querySelectorAll('.nav-link, .list-group-item')].map(a => a.textContent.trim()); const has = navs.includes('Web浏览器'); if (has) { navs.find ? null : null } const item = [...document.querySelectorAll('.nav-link, .list-group-item')].find(a => a.textContent.trim() === 'Web浏览器'); item?.click(); return has })()`)
    check(navOk, 'settings sidebar: plugin page titled Web浏览器')
    await sleep(1000)
    const settingsPage = await evaluate(`(() => {
        const titles = [...document.querySelectorAll('.form-line .title')].map(e => e.textContent.trim())
        return JSON.stringify(titles)
    })()`)
    const sp = JSON.parse(settingsPage)
    check(sp.includes('会话录制器布局') && sp.includes('浏览数据'), 'settings page labels in zh', settingsPage)

    // 4. profiles & connections page → click the profile ROW to edit it
    //    (scoped to the active settings tab body — the left-dock tree has
    //    the same texts)
    await evaluate(`(() => { const item = [...document.querySelectorAll('tab-body.content-tab-active .nav-link, tab-body.content-tab-active .list-group-item')].find(a => /配置和连接|Profiles/.test(a.textContent || '')); item?.click(); return !!item })()`)
    await sleep(1000)
    const opened = await evaluate(`(() => {
        const scope = document.querySelector('tab-body.content-tab-active') || document
        const cells = [...scope.querySelectorAll('span, div')].filter(e => e.children.length === 0 && e.textContent.trim() === 'WV Panel Test')
        if (!cells.length) return 'no-row'
        const row = cells[0].closest('.collapse-item')
        if (!row) return 'no-collapse-item'
        row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
        return 'clicked'
    })()`)
    console.log('edit row click:', opened)
    await sleep(1500)

    const modal = JSON.parse(await evaluate(`(() => {
        const w = document.querySelector('ngb-modal-window, .modal-content')
        if (!w) return JSON.stringify({ err: 'no-modal' })
        // OUR url input, identified by its unique placeholder (the modal's
        // first text input is Tabby's own name field)
        const input = w.querySelector('input[placeholder^="https://example.internal"]')
        const ib = input ? input.getBoundingClientRect() : null
        const line = input?.closest('.form-line')
        const hb = line?.querySelector('.header')?.getBoundingClientRect()
        const wb = (w.querySelector('.modal-dialog') || w).getBoundingClientRect()
        const titles = [...w.querySelectorAll('.form-line .title')].map(d => d.textContent.trim())
        const desc = [...w.querySelectorAll('.form-line .description')].map(d => d.textContent.trim().slice(0, 26))
        return JSON.stringify({
            inputWidth: ib ? Math.round(ib.width) : 0,
            modalWidth: Math.round(wb.width),
            inputBelowHeader: ib && hb ? ib.top >= hb.bottom - 2 : false,
            titles, desc,
        })
    })()`))
    console.log('modal form:', JSON.stringify(modal))
    if (!modal.err) {
        check(modal.inputWidth > modal.modalWidth * 0.4, 'URL input spans most of the modal width', `w=${modal.inputWidth}/${modal.modalWidth}`)
        check(modal.inputBelowHeader, 'URL input sits BELOW the description (own line)')
        check(modal.titles.includes('忽略证书错误') && modal.desc.some(d => d.includes('从此配置创建')), 'profile edit labels in zh')
    } else {
        check(false, 'edit modal opened', JSON.stringify(modal))
    }
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1`)

    ws.close()
    console.log(failed ? `${failed} CHECK(S) FAILED` : 'ALL CHECKS PASSED')
    process.exitCode = failed ? 1 : 0
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
