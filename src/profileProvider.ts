import { Injectable } from '@angular/core'
import { LocaleService, NewTabParameters, PartialProfile, QuickConnectProfileProvider, TranslateService } from 'tabby-core'

import { hostnameOf, parseQuickConnectQuery, WEBVIEWER_PROFILE_TYPE, WebViewerProfile } from './api'
import { WebViewerI18n } from './i18n'
import { WebViewerProfileSettingsComponent } from './profileSettings.component'
import { WebViewerTabComponent } from './webviewerTab.component'

/** @hidden */
@Injectable({ providedIn: 'root' })
export class WebViewerProfileProvider extends QuickConnectProfileProvider<WebViewerProfile> {
    id = 'webviewer'
    settingsComponent = WebViewerProfileSettingsComponent
    configDefaults = {
        options: {
            url: '',
            partitionId: null,
            ignoreCertErrors: false,
        },
    }

    /** Plain property (the base declares it as one — an accessor override is
     *  a TS error); kept fresh by re-assigning on every locale change. */
    name = 'Web viewer'

    constructor (
        private translate: TranslateService,
        locale: LocaleService,
        // injected for its side effect: instantiates on first injection and
        // merges our zh-CN table into the host TranslateService at load
        i18n: WebViewerI18n,
    ) {
        super()
        void i18n
        const set = () => {
            this.name = this.translate.instant('Web viewer')
        }
        set()
        locale.localeChanged$.subscribe(set)
    }

    async getBuiltinProfiles (): Promise<PartialProfile<WebViewerProfile>[]> {
        return [
            // Single directly-launchable builtin entry. Saved profiles with
            // a URL are created via Tabby's own "Save tab as profile"
            // (tab context menu) — a separate template entry would show up
            // in the panel as a duplicate connection type
            {
                id: 'webviewer',
                type: WEBVIEWER_PROFILE_TYPE,
                name: this.translate.instant('Web viewer'),
                icon: 'fas fa-globe',
                isBuiltin: true,
                options: {
                    url: '',
                    partitionId: null,
                    ignoreCertErrors: false,
                },
            } as PartialProfile<WebViewerProfile>,
        ]
    }

    async getNewTabParameters (profile: WebViewerProfile): Promise<NewTabParameters<WebViewerTabComponent>> {
        return { type: WebViewerTabComponent, inputs: { profile } }
    }

    quickConnect (query: string): PartialProfile<WebViewerProfile> | null {
        const url = parseQuickConnectQuery(query)
        if (!url) {
            return null
        }
        return {
            id: `webviewer:qc:${Date.now().toString(36)}`,
            type: WEBVIEWER_PROFILE_TYPE,
            name: hostnameOf(url),
            icon: 'fas fa-globe',
            // partitionId omitted → every pane gets its own fresh browsing identity
            options: { url },
        } as PartialProfile<WebViewerProfile>
    }

    intoQuickConnectString (profile: WebViewerProfile): string | null {
        return profile.options?.url || null
    }

    getSuggestedName (profile: PartialProfile<WebViewerProfile>): string | null {
        return profile.options?.url ? hostnameOf(profile.options.url) : this.translate.instant('Web viewer')
    }

    getDescription (profile: PartialProfile<WebViewerProfile>): string {
        return profile.options?.url ?? ''
    }
}
