import { Injectable } from '@angular/core'
import { LocaleService, TranslateService } from 'tabby-core'
import { SettingsTabProvider } from 'tabby-settings'

import { WebViewerSettingsTabComponent } from './settingsTab.component'

/** @hidden */
@Injectable()
export class WebViewerSettingsTabProvider extends SettingsTabProvider {
    id = 'webviewer'
    icon = 'globe'
    /** Plain property (the base declares it as one — an accessor override is
     *  a TS error); kept fresh by re-assigning on every locale change since
     *  the constructor snapshot happens before the locale is applied. */
    title = 'Web Viewer'

    constructor (translate: TranslateService, locale: LocaleService) {
        super()
        const set = () => {
            this.title = translate.instant('Web Viewer')
        }
        set()
        locale.localeChanged$.subscribe(set)
    }

    getComponentType (): any {
        return WebViewerSettingsTabComponent
    }
}
