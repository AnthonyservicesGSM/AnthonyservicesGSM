/**
 * Tracés vectoriels du logo Café Delmar, inspirés de l'enseigne officielle :
 * « Delmar » en script bleu-vert, « Café » en script bordeaux à droite,
 * cercle crème ouvert bleu-vert et fioriture ondulante sous le nom.
 * Utilisés à la fois dans le logo SVG et sur le panneau 3D (Path2D).
 */
export const LOGO_VIEWBOX = 240;

export const LOGO_PATHS = {
  circleArc: 'M 46 152 A 94 94 0 1 1 212 134',
  // Delmar (bleu-vert)
  delmar: [
    'M 48 126 C 45 105, 50 80, 66 74 C 84 67, 98 78, 95 97 C 92 118, 72 132, 55 127 C 50 125, 48 122, 49 118',
    'M 95 114 C 104 101, 116 98, 115 106 C 114 113, 101 115, 103 121 C 105 128, 114 125, 120 117',
    'M 119 117 C 126 105, 134 82, 131 77 C 127 73, 120 92, 122 109 C 123 119, 127 122, 133 114',
    'M 130 115 C 134 104, 137 100, 138 102 C 139 106, 135 117, 137 118 C 141 118, 144 101, 149 101 C 154 101, 149 117, 151 118 C 154 118, 158 101, 163 101',
    'M 171 105 C 175 100, 181 101, 178 111 C 176 119, 169 121, 169 114 C 169 107, 178 100, 181 103 C 179 111, 179 120, 186 115',
    'M 185 115 C 189 109, 191 101, 192 102 C 193 106, 197 101, 201 101',
  ],
  swash: 'M 28 137 C 68 152, 138 150, 208 116 C 146 146, 72 146, 28 137 Z',
  // Café (bordeaux, placé à droite sous l'arc comme sur la photo 3)
  cafeGroup: 'translate(0 0)',
  cafe: [
    'M 169 58 C 165 52, 157 55, 156 63 C 155 70, 162 72, 167 67',
    'M 170 61 C 173 58, 177 59, 175 64 C 174 68, 169 68, 169 64 C 169 61, 175 60, 176 61 C 175 65, 176 68, 180 65',
    'M 180 66 C 185 57, 188 47, 187 45 C 186 43, 183 50, 184 61 C 185 67, 189 66, 192 62',
    'M 179 55 L 192 53',
    'M 193 63 C 197 58, 203 58, 202 62 C 201 65, 194 66, 195 69 C 197 71, 201 68, 204 66',
  ],
  cafeAccent: 'M 197 53 L 201 48',
};

export const LOGO_COLORS = {
  teal: '#1E5C62',
  burgundy: '#8E2C52',
  cream: '#F7EEDC',
  text: '#1C4E54',
};
