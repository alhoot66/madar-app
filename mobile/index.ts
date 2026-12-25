import {I18nManager} from 'react-native';
import {registerRootComponent} from 'expo';
import App from './App';

// التطبيق عربي فقط: نفرض الاتجاه من اليمين لليسار قبل رسم أي شاشة.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

registerRootComponent(App);
