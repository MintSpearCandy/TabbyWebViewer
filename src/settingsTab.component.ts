import { Component } from '@angular/core'
import { ConfigService, TranslateService } from 'tabby-core'

import { clearAllWebViewerData, listWebViewerPartitions } from './dataManagement'
import { fillCount } from './i18n'

/** @hidden */
@Component({
    template: require('./settingsTab.component.pug'),
    styles: [`
        /* Match the profile-edit page: rows may wrap so wide controls can
           take a full line below their description instead of being pinned
           right of it at 33% width. */
        :host .form-line { flex-wrap: wrap; }
    `],
})
export class WebViewerSettingsTabComponent {
    defaultScheme: string
    recorderLayout: string
    partitionCount: number
    clearing = false
    clearedMessage: string | null = null

    constructor (public config: ConfigService, private translateSvc: TranslateService) {
        this.defaultScheme = config.store.webviewer?.defaultScheme ?? 'https'
        const layout = config.store.webviewer?.recorderLayout
        this.recorderLayout = ['bottom', 'right', 'tab'].includes(layout) ? layout : 'right'
        this.partitionCount = listWebViewerPartitions().length
    }

    /** Translation helper for the template. */
    t (key: string): string {
        return this.translateSvc.instant(key)
    }

    get partitionLine (): string {
        return fillCount(this.t('%n partition(s) currently exist (including panes from previous sessions).'), this.partitionCount)
    }

    save (): void {
        const store = this.config.store
        store.webviewer ??= {}
        store.webviewer.defaultScheme = this.defaultScheme === 'http' ? 'http' : 'https'
        store.webviewer.recorderLayout = ['bottom', 'right', 'tab'].includes(this.recorderLayout) ? this.recorderLayout : 'right'
        this.config.save()
    }

    async clearAll (): Promise<void> {
        if (this.clearing) {
            return
        }
        this.clearing = true
        this.clearedMessage = null
        try {
            const n = await clearAllWebViewerData()
            this.partitionCount = listWebViewerPartitions().length
            this.clearedMessage = fillCount(this.t('Cleared %n partition(s).'), n)
        } finally {
            this.clearing = false
        }
    }
}
