"""
Fabrique src/widgets/iconMasks.ts : la silhouette (transparence seule) des icônes dessinées utilisées par les widgets,
pour les teindre d'une seule couleur dans le widget (« Couleur des icônes », « Couleurs du fond d'écran »).
À relancer seulement si une de ces icônes change :  python3 scripts/widget-masks.py   (il faut Pillow).
"""
import base64
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS = {
    'micro': 'micro.png',
    'lune': 'lune-crepuscule.png',
    'coucher': 'coucher.png',
    'endormissement': 'endormissement.png',
    'reveil': 'reveil.png',
    'lever': 'lever.png',
}
SIZE = 128

lines = [
    '// Fichier généré par scripts/widget-masks.py : ne pas modifier à la main.',
    '// Silhouette (transparence 0-255, ligne par ligne) des icônes dessinées des widgets, en ' + str(SIZE) + ' × ' + str(SIZE) + '.',
    'export const MASK_SIZE = ' + str(SIZE) + ';',
    'export const ICON_MASKS: Record<string, string> = {',
]
for name, file in ICONS.items():
    im = Image.open(os.path.join(ROOT, 'assets', 'ui', file)).convert('RGBA')
    if im.size != (SIZE, SIZE):
        im = im.resize((SIZE, SIZE), Image.LANCZOS)
    alpha = im.getchannel('A').tobytes()
    lines.append("  %s: '%s'," % (name, base64.b64encode(alpha).decode()))
lines.append('};')
with open(os.path.join(ROOT, 'src', 'widgets', 'iconMasks.ts'), 'w') as f:
    f.write('\n'.join(lines) + '\n')
print('ok')
