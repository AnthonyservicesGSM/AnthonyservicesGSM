/**
 * Tracés vectoriels de l'enseigne ronde officielle Café Delmar (photo enseigne-delmar-logo.jpg).
 * Repère carré 1024x1024 centré en (512, 512), rayon du disque émaillé bleu glacier = 512.
 * Utilisés pour générer la texture 3D du panneau rond posé sur le pignon d'entrée.
 */
export const SIGN_LOGO = {
  // Arc ouvert supérieur et arc inférieur de l'ellipse fine teal (ellipse centre (492,466), rx=410, ry=318)
  ring: { cx: 492, cy: 466, rx: 410, ry: 318, topStartDeg: 222, topEndDeg: 308, botStartDeg: 136, botEndDeg: 32 },
  delmarTeal: '#1B6270',
  cafeBurgundy: '#B2345C',
  dPath: 'M 28 510 C 50 446, 80 350, 114 306 C 148 264, 238 274, 286 324 C 326 366, 316 444, 262 486 C 212 524, 122 526, 54 516',
  dLineWidth: 30,
  dFlourish: 'M 4 568 C 115 530, 245 505, 398 492',
  elmar: [
    'M 336 522 C 386 505, 450 472, 446 448 C 442 426, 394 438, 380 480 C 366 520, 398 538, 456 508',
    'M 450 512 C 500 450, 564 352, 560 306 C 556 276, 510 298, 496 380 C 482 466, 492 534, 542 520',
    'M 542 528 C 556 484, 574 432, 594 428 C 614 424, 620 440, 608 486 C 603 504, 600 518, 602 530 C 618 476, 636 428, 654 428 C 674 428, 676 448, 662 492 C 658 506, 656 520, 660 530 C 672 512, 688 498, 702 492',
    'M 816 436 C 792 420, 748 434, 736 478 C 726 518, 754 536, 786 512 C 806 496, 816 462, 818 436 C 814 476, 802 522, 826 526',
    'M 826 532 C 842 496, 858 448, 866 434 C 870 428, 874 442, 872 462 C 884 438, 912 424, 932 434 C 944 442, 940 458, 928 454',
  ],
  elmarLineWidth: 21,
  cafe: [
    'M 764 315 C 740 280, 692 296, 692 350 C 692 400, 738 412, 765 378',
    'M 814 336 C 791 320, 772 350, 780 381 C 788 400, 807 385, 814 348 C 810 374, 810 393, 829 385',
    'M 833 389 C 856 335, 875 277, 879 265 C 883 250, 860 273, 848 324 C 837 366, 837 397, 856 393',
    'M 889 362 C 908 335, 941 335, 937 358 C 933 374, 893 370, 897 389 C 901 405, 934 397, 956 378',
  ],
  cafeLineWidth: 17,
  cafeFBar: 'M 810 322 L 866 314',
  cafeAccent: 'M 918 318 L 928 294',
};
