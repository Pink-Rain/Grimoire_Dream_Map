import { registerRootComponent } from 'expo';
import { createElement } from 'react';

import { registerWidgets } from './src/widgets/register';

// Widgets de l'écran d'accueil (Android seulement ; rien ailleurs), enregistrés en premier : quand Android réveille
// l'app en arrière-plan pour dessiner un widget, seul le code des widgets est chargé, pas toute l'app.
registerWidgets();

// L'app n'est chargée que lorsqu'un écran s'ouvre vraiment (pas pendant la tâche de fond des widgets).
function Root() {
  const App = require('./src/App').default;
  return createElement(App);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Root);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Root);
