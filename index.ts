import { registerRootComponent } from 'expo';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import App from './App';
import { widgetTaskHandler } from './src/widget/handler';

registerRootComponent(App);
// Runs in the background when the home screen widget is added, updated or tapped.
registerWidgetTaskHandler(widgetTaskHandler);
