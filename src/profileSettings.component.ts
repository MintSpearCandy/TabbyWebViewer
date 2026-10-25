import { Component } from '@angular/core'
import { TranslateService } from 'tabby-core'

import { WebViewerProfile } from './api'

/** @hidden */
@Component({
    template: require('./profileSettings.component.pug'),
    styles: [`
        /* The host's .form-line is a nowrap flex row with the control pinned
           right of the description at 33% — unreadable for URLs. Wrap the
           row and give the URL input a full-width line of its own. */
        :host .form-line { flex-wrap: wrap; }
        .wv-full-row { flex: 1 1 100%; }
        .wv-full-row input { width: 100%; }
    `],
})
export class WebViewerProfileSettingsComponent {
    // Injected by tabby-settings as a ConfigProxy over the profile
    profile: WebViewerProfile

    constructor (private translateSvc: TranslateService) {}

    /** Translation helper for the template. */
    t (key: string): string {
        return this.translateSvc.instant(key)
    }

    /** A profile-scoped partition id means "share data between panes of this profile". */
    get sharedPartition (): boolean {
        return !!this.profile.options.partitionId?.startsWith('profile-')
    }

    onSharedPartitionChange (v: boolean): void {
        this.profile.options.partitionId = v
            ? 'profile-' + String(this.profile.id).replace(/[^a-z0-9-]+/gi, '-').toLowerCase()
            : null
    }
}
