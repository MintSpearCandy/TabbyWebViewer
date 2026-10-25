/**
 * @hidden
 * Plugin-side translations, merged into Tabby's TranslateService.
 *
 * Keys are the English source strings — under any locale without our table
 * (or before it applies) `instant(key)` returns the key itself, so English
 * remains the built-in fallback exactly like Tabby's own po files.
 *
 * Dynamic counts use a `%n` placeholder replaced in code (NOT {{n}}): the
 * host compiles translations with a message-format compiler whose brace
 * semantics differ, and `%n` is inert under both.
 */
import { Injectable } from '@angular/core'
import { LocaleService, TranslateService } from 'tabby-core'

const zhCN: Record<string, string> = {
    'Web viewer': 'Web浏览器',
    'Web Viewer': 'Web浏览器',

    // profile edit page
    'Page to open when a pane is created from this profile (localhost / IP default to http://, other hosts to https://)':
        '从此配置创建窗格时打开的页面（localhost / IP 默认 http://，其他主机默认 https://）',
    'Ignore certificate errors': '忽略证书错误',
    'Trust self-signed certificates. Only applies to this profile\'s browsing data': '信任自签名证书。仅作用于该配置的浏览数据',
    'Share browsing data between panes of this profile': '在此配置的窗格间共享浏览数据',
    'Off: every pane gets its own isolated, persistent cookie jar. On: panes of this profile share one login':
        '关：每个窗格拥有独立的持久 Cookie 存储。开：此配置的窗格共享同一登录状态',

    // settings page
    'Default scheme for bare hosts': '裸主机名的默认协议',
    'Scheme prepended when a URL without one is entered (localhost and IP hosts always use http)':
        '输入不带协议的 URL 时自动补充的前缀（localhost 与 IP 主机始终使用 http）',
    'Session recorder layout': '会话录制器布局',
    'Where the recorder panel appears. Bottom ↔ right switch live for an open panel; the detached tab applies the next time you start recording. Re-click the record button to bring a hidden panel back.':
        '录制面板的出现位置。底部 ↔ 右侧对已打开的面板即时生效；独立标签页在下一次开始录制时生效。再次点击录制按钮可召回隐藏的面板。',
    'Right drawer (in pane, default)': '右侧抽屉（窗格内，默认）',
    'Bottom drawer (in pane)': '底部抽屉（窗格内）',
    'Detached tab (split-friendly)': '独立标签页（适合分屏）',
    'Browsing data': '浏览数据',
    'Each pane keeps its own isolated, persistent cookie jar on disk.': '每个窗格在磁盘上保有自己隔离且持久的 Cookie 存储。',
    '%n partition(s) currently exist (including panes from previous sessions).': '当前共存在 %n 个分区（含以往会话的窗格）。',
    'Clear all browsing data': '清除全部浏览数据',
    'Clearing…': '清除中…',
    'Cleared %n partition(s).': '已清除 %n 个分区。',

    // pane toolbar / pages
    'Reload (F5)': '重新加载 (F5)',
    'Stop': '停止',
    'Back (Alt+Left)': '后退 (Alt+Left)',
    'Forward (Alt+Right)': '前进 (Alt+Right)',
    'Enter a URL…': '输入 URL…',
    'Developer tools (F12)': '开发者工具 (F12)',
    'Session recorder (console · network · events)': '会话录制器（console · network · events）',
    'Clear pane browsing data (cookies, storage, cache)': '清除此窗格的浏览数据（cookies、存储、缓存）',
    'Open in system browser': '在系统浏览器中打开',
    'Enter a URL in the address bar above': '在上方地址栏输入 URL',
    'Failed to load page': '页面加载失败',
    'error': '错误',
    'Reload': '重新加载',

    // tab context menu
    'Reload page': '重新加载页面',
    'Copy current URL': '复制当前 URL',
    'Clear browsing data': '清除浏览数据',

    // certificate warning interstitial
    'Your connection is not private': '您的连接不是私密连接',
    'Certificate warning body': '该站点的安全证书不受信任，且此配置未开启“忽略证书错误”。攻击者可能正在尝试窃取你的信息（例如密码或消息）。',
    'Proceed anyway (unsafe)': '仍要访问（不安全）',
}

@Injectable({ providedIn: 'root' })
export class WebViewerI18n {
    constructor (
        translate: TranslateService,
        locale: LocaleService,
    ) {
        const apply = (lang: string) => {
            if (typeof lang === 'string' && lang.startsWith('zh')) {
                // merge (extend): Tabby's own po entries for the lang stay
                translate.setTranslation(lang, zhCN, true)
            }
        }
        // localeChanged$ fires after each setLocale, including the one that
        // loads Tabby's own po (which REPLACES the lang dict) — re-merging
        // there keeps our keys alive across locale switches
        apply(locale.getLocale())
        locale.localeChanged$.subscribe(apply)
    }
}

/** Replace the %n placeholder in a (translated) template. */
export function fillCount (template: string, n: number): string {
    return template.replace('%n', String(n))
}
