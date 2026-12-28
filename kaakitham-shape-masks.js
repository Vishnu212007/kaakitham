/**
 * ============================================================================
 * Kaakitham Shape Masks & Templates Plugin (kaakitham-shape-masks.js)
 *
 * Self-contained, zero-dependency plugin for Kaakitham PPT Workspace.
 * Automatically docks into Kaakitham's "Insert" ribbon (next to Shapes /
 * Merge Shapes) and the "SHAPES & MERGE" panel.
 *
 * Features:
 *  - Full 96-Shape Brush SVG Library (6 Packs, normalized viewBox="0 0 200 200")
 *  - Template 1: SVG Photo Mask + Recessed Inner Shadow + Wipe (From Left)
 *  - Template 2: Grouped Diagonal Pill Collage Mask (Single Continuous Photo)
 *  - Template 3: Curved Split-Text Cutout Mask (Live Motion / Image / Video)
 *  - Persistent multi-slide adjustable placement (drag, resize, align)
 *  - PPTX viewer layout guard (keeps Header, Home/Exit, Edit & full slide)
 * ============================================================================
 */
(function (global) {
  'use strict';

  // =========================================================================
  // 1. COMPLETE 96-SHAPE SVG LIBRARY (6 PACKS)
  // =========================================================================
  const SHAPE_LIBRARY = [
    // --- PACK 1: A-Z BRUSH ALPHABET (26) ---
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-a', name: 'Brush A', d: 'M88 22 C96 18 110 20 116 30 L166 168 C170 178 158 184 146 180 L132 174 L120 138 L76 140 L64 176 C56 184 40 180 42 168 L84 30 Z M98 62 L82 114 L114 112 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-b', name: 'Brush B', d: 'M46 26 C54 20 76 22 108 22 C142 22 158 40 156 64 C154 82 142 94 128 98 C148 104 164 122 160 146 C156 172 134 182 98 182 L50 180 C42 178 42 166 44 152 L46 26 Z M76 48 L76 86 L106 86 C122 86 128 76 128 66 C128 54 118 48 104 48 Z M76 112 L76 154 L108 154 C126 154 134 144 132 132 C130 118 120 112 106 112 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-c', name: 'Brush C', d: 'M154 58 C142 44 124 38 104 40 C74 44 58 72 60 104 C62 136 82 158 112 158 C130 158 144 150 156 138 C164 146 168 158 158 168 C142 182 120 188 96 186 C54 182 28 148 30 102 C32 54 62 18 108 16 C132 14 154 24 168 40 C172 48 162 62 154 58 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-d', name: 'Brush D', d: 'M44 28 C52 22 72 22 100 22 C146 22 172 54 170 102 C168 150 140 180 96 180 L48 178 C40 176 40 162 42 146 L44 28 Z M74 50 L74 152 L98 152 C126 152 140 132 140 100 C140 68 126 50 98 50 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-e', name: 'Brush E', d: 'M48 26 C58 22 142 20 156 26 C162 34 158 48 148 50 L78 52 L78 88 L138 86 C146 88 148 104 138 110 L78 112 L78 150 L152 148 C162 150 164 168 154 176 L52 178 C44 176 44 162 46 146 L48 26 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-f', name: 'Brush F', d: 'M52 26 C64 22 146 20 158 26 C164 36 158 48 148 52 L82 54 L82 92 L140 90 C148 94 148 110 138 116 L82 118 L82 170 C80 180 62 184 54 174 L52 26 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-g', name: 'Brush G', d: 'M156 54 C142 40 124 36 104 38 C72 42 56 70 58 104 C60 136 80 158 110 158 C126 158 138 152 144 144 L144 118 L108 120 C98 118 98 100 108 94 L162 92 C170 94 172 106 170 120 L168 164 C154 178 130 186 102 186 C56 184 28 150 28 102 C28 54 60 16 108 16 C134 16 156 26 168 42 C170 50 162 58 156 54 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-h', name: 'Brush H', d: 'M44 28 C52 20 70 22 74 32 L76 86 L128 84 L130 30 C134 20 152 20 158 30 L160 170 C156 180 138 182 132 172 L128 114 L76 116 L74 172 C68 182 48 180 44 170 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-i', name: 'Brush I', d: 'M62 28 C76 22 128 22 142 28 C148 36 144 48 134 52 L116 54 L116 148 L136 150 C146 154 148 168 138 176 L62 176 C52 172 52 156 62 150 L84 148 L84 54 L64 52 C54 48 54 34 62 28 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-j', name: 'Brush J', d: 'M114 26 C126 22 144 24 148 34 L146 132 C144 166 120 184 86 184 C60 184 42 170 38 152 C38 140 52 134 62 142 C68 152 76 156 88 156 C106 156 114 144 114 124 L114 26 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-k', name: 'Brush K', d: 'M46 26 C56 20 72 22 76 32 L76 92 L134 28 C144 20 162 28 156 42 L106 98 L162 164 C168 176 152 186 138 176 L84 116 L76 126 L76 172 C70 182 50 180 46 170 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-l', name: 'Brush L', d: 'M52 26 C62 20 78 22 82 32 L82 148 L152 146 C162 150 164 168 152 176 L56 178 C48 174 48 160 50 144 L52 26 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-m', name: 'Brush M', d: 'M32 172 L36 30 C40 20 58 20 66 30 L100 94 L136 30 C144 20 162 22 166 32 L170 172 C166 182 148 182 142 172 L138 82 L110 132 C104 140 94 140 88 132 L62 84 L58 172 C52 182 34 182 32 172 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-n', name: 'Brush N', d: 'M42 172 L44 30 C48 20 66 20 74 30 L130 124 L132 30 C136 20 156 20 160 30 L158 172 C154 182 136 182 128 172 L72 78 L70 172 C64 182 44 182 42 172 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-o', name: 'Brush O', d: 'M100 18 C148 18 174 52 172 100 C170 150 142 184 98 184 C52 184 26 150 28 100 C30 50 56 18 100 18 Z M100 46 C74 46 58 70 58 100 C58 132 74 156 100 156 C126 156 142 132 142 100 C142 68 126 46 100 46 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-p', name: 'Brush P', d: 'M48 26 C58 20 82 22 110 22 C146 22 164 44 162 74 C160 106 138 124 104 124 L78 124 L78 172 C72 182 52 180 48 170 Z M78 50 L78 96 L106 96 C124 96 132 86 132 72 C132 58 122 50 106 50 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-q', name: 'Brush Q', d: 'M100 18 C146 18 172 50 170 98 C168 124 160 144 148 158 L168 176 C172 184 160 192 150 186 L128 172 C118 178 108 182 96 182 C52 182 28 148 28 98 C28 50 54 18 100 18 Z M100 46 C74 46 58 68 58 98 C58 130 74 152 100 152 C124 152 140 130 140 98 C140 68 124 46 100 46 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-r', name: 'Brush R', d: 'M46 26 C56 20 80 22 108 22 C144 22 162 42 160 72 C158 94 144 110 124 116 L160 168 C164 178 148 186 136 176 L96 122 L76 122 L76 172 C70 182 50 180 46 170 Z M76 50 L76 94 L104 94 C122 94 130 84 130 72 C130 58 120 50 104 50 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-s', name: 'Brush S', d: 'M148 48 C134 38 116 36 100 38 C82 40 72 48 72 60 C72 72 86 78 112 84 C146 92 164 108 162 136 C160 166 134 184 96 184 C68 184 46 174 36 158 C34 148 48 138 58 144 C70 154 84 158 100 158 C118 158 132 150 132 136 C132 122 118 116 92 110 C58 102 42 86 42 60 C42 32 68 14 104 14 C128 14 148 22 158 34 C162 42 154 52 148 48 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-t', name: 'Brush T', d: 'M36 28 C52 22 150 20 166 28 C172 38 166 52 156 54 L116 54 L116 172 C110 182 90 182 84 172 L84 54 L46 54 C34 50 30 36 36 28 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-u', name: 'Brush U', d: 'M44 30 C50 20 70 22 74 32 L74 122 C74 144 84 156 102 156 C120 156 130 144 130 122 L130 32 C134 22 154 20 160 30 L160 124 C160 162 136 184 102 184 C66 184 44 162 44 124 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-v', name: 'Brush V', d: 'M36 32 C42 20 62 22 68 34 L100 134 L134 34 C140 22 160 22 164 34 L116 174 C110 184 90 184 84 174 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-w', name: 'Brush W', d: 'M22 34 C28 22 46 22 52 34 L70 124 L90 54 C94 44 108 44 112 54 L132 124 L150 34 C156 22 174 24 178 36 L148 172 C144 182 126 182 120 172 L100 106 L82 172 C76 182 58 182 54 172 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-x', name: 'Brush X', d: 'M40 34 C46 22 64 22 72 32 L100 76 L130 32 C138 22 156 24 160 36 L120 98 L164 166 C168 178 150 184 140 174 L100 122 L62 174 C52 184 34 178 38 166 L80 98 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-y', name: 'Brush Y', d: 'M36 32 C42 20 62 22 68 32 L100 88 L134 32 C140 22 160 22 164 34 L116 114 L116 172 C110 182 90 182 84 172 L84 114 Z' },
    { packId: 'pack-alphabet', packName: 'A–Z Brush', id: 'letter-z', name: 'Brush Z', d: 'M44 28 C58 22 146 22 158 28 C164 36 162 46 154 56 L84 148 L156 146 C166 150 166 168 156 176 L46 178 C38 172 38 160 46 150 L116 54 L46 54 C36 50 36 34 44 28 Z' },

    // --- PACK 2: GEOMETRIC & ICON BRUSHES (14) ---
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-4seg-ring', name: '4-Segment Ring', d: 'M108 22 A78 78 0 0 1 178 92 L144 92 A44 44 0 0 0 108 56 Z M178 108 A78 78 0 0 1 108 178 L108 144 A44 44 0 0 0 144 108 Z M92 178 A78 78 0 0 1 22 108 L56 108 A44 44 0 0 0 92 144 Z M22 92 A78 78 0 0 1 92 22 L92 56 A44 44 0 0 0 56 92 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-2seg-ring', name: '2-Segment Ring', d: 'M24 90 A76 76 0 0 1 176 90 L142 90 A42 42 0 0 0 58 90 Z M176 110 A76 76 0 0 1 24 110 L58 110 A42 42 0 0 0 142 110 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-rough-circle', name: 'Rough Circle', d: 'M102 18 C148 16 184 52 182 102 C180 150 146 184 98 182 C48 180 16 146 18 98 C20 50 54 20 102 18 Z M100 38 C64 40 38 66 38 100 C38 136 66 162 102 160 C138 158 162 134 162 100 C162 64 134 36 100 38 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-c-arc', name: 'Open C-Arc', d: 'M148 44 C132 28 110 20 86 24 C44 30 18 68 22 110 C26 154 64 182 108 178 C128 176 144 168 156 154 C162 146 152 134 142 140 C130 148 116 152 102 150 C72 146 50 122 50 96 C50 68 72 46 100 46 C116 46 128 52 138 62 C146 68 158 54 148 44 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-spray-ring', name: 'Spray Ring', d: 'M100 24 L114 20 L124 28 L140 28 L148 40 L164 46 L168 62 L180 74 L176 90 L184 106 L174 120 L178 136 L164 146 L160 162 L144 168 L134 180 L116 176 L100 184 L84 176 L66 180 L56 166 L40 162 L36 146 L22 134 L26 118 L18 102 L26 86 L22 70 L36 60 L40 44 L56 38 L68 26 L84 28 Z M100 62 A38 38 0 1 0 100 138 A38 38 0 1 0 100 62 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-hand-square', name: 'Hand Square', d: 'M26 28 C64 24 136 22 174 26 C178 66 176 134 172 174 C132 178 64 176 26 172 C22 132 24 64 26 28 Z M46 48 L48 152 L152 150 L150 46 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-hand-triangle', name: 'Hand Triangle', d: 'M100 22 L178 172 L22 174 Z M100 58 L54 150 L146 148 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-double-triangle', name: 'Double Triangle', d: 'M100 18 L184 174 L16 174 Z M100 44 L40 158 L160 158 Z M100 66 L142 146 L58 146 Z M100 88 L76 134 L124 134 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-vert-stripes', name: 'Vertical Stripes', d: 'M26 26 H40 V174 H26 Z M50 26 H64 V174 H50 Z M74 26 H88 V174 H74 Z M98 26 H112 V174 H98 Z M122 26 H136 V174 H122 Z M146 26 H160 V174 H146 Z M168 26 H178 V174 H168 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-diag-stripes', name: 'Diagonal Stripes', d: 'M24 60 L60 24 H84 L24 84 Z M24 108 L108 24 H132 L24 132 Z M24 156 L156 24 H176 V28 L28 176 H24 Z M52 176 L176 52 V76 L76 176 Z M100 176 L176 100 V124 L124 176 Z M148 176 L176 148 V176 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-4dots', name: '4-Dot Cluster', d: 'M68 42 C84 40 94 56 88 74 C82 90 62 94 50 82 C38 68 48 44 68 42 Z M134 54 C150 52 160 70 152 88 C144 104 124 106 114 92 C104 78 114 56 134 54 Z M76 112 C94 110 104 128 96 146 C88 162 66 164 56 150 C46 136 56 114 76 112 Z M138 122 C154 120 162 138 154 154 C146 168 126 170 118 156 C110 142 120 124 138 122 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-brush-line', name: 'Brush Line', d: 'M16 94 C54 86 146 84 184 92 C190 98 188 108 180 112 C140 116 56 114 20 110 C12 106 12 98 16 94 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-snowflake', name: 'Snowflake', d: 'M94 18 H106 V86 L154 38 L162 46 L114 94 H182 V106 H114 L162 154 L154 162 L106 114 V182 H94 V114 L46 162 L38 154 L86 106 H18 V94 H86 L38 46 L46 38 L94 86 Z' },
    { packId: 'pack-geometric', packName: 'Geometric', id: 'geo-flower-splash', name: 'Flower Splash', d: 'M100 22 C116 22 124 44 118 64 C138 50 162 56 168 74 C174 92 154 106 136 106 C154 118 164 142 150 158 C136 172 114 160 104 144 C102 164 86 180 68 174 C50 168 48 144 62 128 C40 132 22 118 24 98 C26 80 48 74 68 82 C54 62 60 36 78 30 C86 26 94 22 100 22 Z' },

    // --- PACK 3: BLOBS, SPLATTERS & FRAMES (14) ---
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-swirl', name: 'Ink Swirl', d: 'M112 24 C154 28 180 64 176 108 C172 152 138 180 94 178 C50 176 20 142 22 98 C24 58 52 28 88 24 C98 22 104 34 94 40 C78 48 76 62 92 64 C104 66 104 22 112 24 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-figure8', name: 'Figure-8 Blob', d: 'M100 20 C132 20 150 42 146 68 C142 86 130 94 128 102 C132 110 156 122 158 146 C160 172 136 186 100 186 C64 186 40 170 42 144 C44 120 66 110 72 102 C68 94 54 84 52 66 C50 40 68 20 100 20 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-rough-square', name: 'Rough Patch', d: 'M32 34 L54 28 L78 32 L106 26 L134 32 L166 28 L172 56 L168 88 L174 120 L168 166 L142 172 L108 168 L74 174 L36 168 L28 136 L34 102 L26 68 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-splatter', name: 'Paint Splatter', d: 'M98 42 C112 42 122 54 130 48 L142 36 L136 58 C148 64 166 60 162 74 C156 86 142 88 144 102 C146 116 168 124 156 136 C144 146 132 134 122 144 C112 154 118 178 102 176 C88 174 88 154 78 148 C66 142 50 156 42 144 C36 132 54 120 52 106 C50 92 28 86 36 72 C44 60 62 70 70 60 C78 50 84 42 98 42 Z M168 38 A8 8 0 1 0 168 54 A8 8 0 1 0 168 38 Z M34 42 A6 6 0 1 0 34 54 A6 6 0 1 0 34 42 Z M164 156 A7 7 0 1 0 164 170 A7 7 0 1 0 164 156 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-kidney', name: 'Kidney Blob', d: 'M76 26 C114 18 158 36 166 76 C174 114 154 164 116 176 C82 186 58 164 62 138 C66 114 52 102 40 88 C24 68 40 34 76 26 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-soft-tri', name: 'Soft Triangle', d: 'M126 24 C154 20 174 52 172 104 C170 156 154 176 102 178 C50 180 24 166 32 132 C40 98 92 28 126 24 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-sketch-circle', name: 'Sketch Circle', d: 'M100 22 C146 20 178 56 178 100 C178 148 144 178 98 178 C52 178 22 144 22 98 C22 52 54 24 100 22 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-sketch-oval', name: 'Sketch Oval', d: 'M142 36 C176 54 182 104 154 142 C126 178 72 184 42 158 C14 134 20 82 52 50 C82 22 114 22 142 36 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-grunge-sq', name: 'Grunge Square', d: 'M30 30 H170 V170 H30 Z M52 54 L68 62 L58 76 Z M126 48 L146 58 L134 74 Z M72 118 L94 126 L80 144 Z M130 120 L150 138 L124 148 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-diag-swipe', name: 'Diagonal Swipe', d: 'M144 26 L176 54 L60 174 L24 146 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-pear', name: 'Pear Blob', d: 'M100 22 C122 22 134 46 136 74 C138 100 162 118 160 146 C158 172 132 182 100 182 C68 182 42 172 40 146 C38 118 62 100 64 74 C66 46 78 22 100 22 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-rounded-sq', name: 'Soft Square', d: 'M56 26 H144 C164 26 174 36 174 56 V144 C174 164 164 174 144 174 H56 C36 174 26 164 26 144 V56 C26 36 36 26 56 26 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-pebble', name: 'Pebble Mask', d: 'M96 28 C134 26 174 48 176 88 C178 128 148 170 104 174 C60 178 24 148 24 108 C24 68 58 30 96 28 Z' },
    { packId: 'pack-blobs', packName: 'Blobs', id: 'blob-cloud-ink', name: 'Ink Cloud', d: 'M62 66 C70 36 112 28 134 50 C162 46 184 74 174 104 C186 132 162 164 132 158 C114 180 74 178 60 154 C30 156 16 124 30 98 C24 72 44 58 62 66 Z' },

    // --- PACK 4: SCRIBBLES & DYNAMIC STROKES (14) ---
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-zigzag', name: 'Zig-Zag', d: 'M26 68 L84 28 L96 42 L48 82 L130 34 L144 50 L44 126 L160 66 L172 84 L62 162 L166 118 L174 136 L88 178 L76 160 L124 134 L42 156 L30 138 L112 88 L30 116 L20 98 L72 62 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-marker-wave', name: 'Marker Wave', d: 'M24 146 L46 42 L72 42 L68 118 L96 46 L122 46 L116 122 L148 58 L174 62 L152 154 L126 152 L134 94 L106 154 L80 152 L88 90 L54 156 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-coil', name: 'Coil Scribble', d: 'M36 62 C78 24 138 30 144 58 C150 86 58 98 46 118 C36 138 148 110 164 136 C176 158 104 182 54 172 C46 166 50 152 62 152 C104 156 144 144 136 134 C126 124 26 152 24 120 C22 88 122 76 116 58 C110 44 68 54 48 76 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-ribbon-swirl', name: 'Ribbon Swirl', d: 'M32 68 C74 26 138 20 162 46 C182 68 156 118 116 144 C92 160 98 174 128 172 C112 184 74 176 74 148 C74 118 134 86 132 62 C130 46 86 52 46 88 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-tornado', name: 'Tornado Funnel', d: 'M32 34 C72 20 142 20 168 38 C172 52 150 62 126 68 C144 74 148 88 122 98 C134 106 132 120 112 128 C122 138 116 154 98 164 L92 182 L76 164 C64 148 74 134 84 126 C58 118 54 102 74 92 C44 82 38 64 56 54 C36 48 28 40 32 34 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-bowtie', name: 'Bowtie Stroke', d: 'M26 36 L96 86 L168 32 L176 164 L102 114 L30 168 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-lightning', name: 'Lightning Bolt', d: 'M118 18 L46 106 L94 106 L74 182 L156 90 L106 90 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-play-tri', name: 'Play Triangle', d: 'M46 28 C58 24 162 84 170 98 C174 106 58 176 46 172 C38 168 38 34 46 28 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-hatched', name: 'Hatched Block', d: 'M32 62 L62 32 L76 46 L46 76 Z M32 104 L104 32 L118 46 L46 118 Z M32 146 L146 32 L160 46 L46 160 Z M58 162 L162 58 L176 72 L72 176 Z M100 162 L162 100 L176 114 L114 176 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-slash', name: 'Brush Slash', d: 'M158 22 C172 30 178 46 168 62 L62 174 C48 182 30 172 28 156 L136 32 C144 22 150 18 158 22 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-flame', name: 'Flame Stroke', d: 'M104 18 C126 52 162 76 158 124 C156 160 128 182 96 182 C62 182 38 156 42 120 C46 92 66 74 72 52 C82 68 84 82 94 74 C96 52 94 34 104 18 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-double-wave', name: 'Double Wave', d: 'M22 76 C52 38 86 38 108 70 C130 102 156 102 178 66 L184 96 C158 134 124 134 100 100 C78 68 54 68 28 106 Z M22 134 C52 96 86 96 108 128 C130 160 156 160 178 124 L184 154 C158 192 124 192 100 158 C78 126 54 126 28 164 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-spiral', name: 'Spiral Dab', d: 'M100 100 C100 84 122 84 124 102 C126 126 88 134 74 114 C56 88 76 52 110 52 C150 52 168 94 156 132 C142 172 90 184 52 160 C24 142 18 96 36 62 L54 74 C40 98 44 130 66 144 C94 160 130 150 138 122 C146 96 132 72 108 72 C88 72 78 90 88 104 C96 114 108 108 108 100 Z' },
    { packId: 'pack-scribbles', packName: 'Scribbles', id: 'scr-starburst', name: 'Starburst', d: 'M100 16 L116 68 L168 38 L138 86 L186 104 L136 122 L166 168 L116 140 L100 186 L84 140 L34 168 L64 122 L14 104 L62 86 L32 38 L84 68 Z' },

    // --- PACK 5: PAINT PATCHES & WAVY RIBBONS (14) ---
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-cloud-patch', name: 'Cloud Patch', d: 'M46 46 C72 28 128 28 154 48 C178 68 178 132 152 154 C126 174 70 174 44 152 C22 132 22 66 46 46 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-pyramid', name: 'Painted Pyramid', d: 'M96 24 C112 22 166 126 176 154 C180 168 158 176 100 176 C42 176 20 168 24 154 C34 126 82 26 96 24 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-m-wave', name: 'M-Wave Ribbon', d: 'M24 152 C32 82 54 34 78 36 C100 38 104 98 118 98 C132 98 140 42 162 44 C178 46 184 108 174 154 C166 166 146 164 144 148 C142 120 138 96 130 116 C120 140 94 142 86 116 C78 90 66 106 56 152 C48 166 26 166 24 152 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-swatch', name: 'Paint Swatch', d: 'M28 52 C68 38 136 36 174 48 C180 76 178 124 170 152 C132 164 64 162 26 148 C20 120 22 76 28 52 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-scurve', name: 'S-Curve Ribbon', d: 'M138 24 C166 36 162 72 124 94 C94 112 96 130 132 146 C158 158 148 184 112 182 C68 180 42 154 48 124 C54 96 92 84 106 68 C116 56 102 42 74 46 C54 48 48 30 68 24 C96 16 122 18 138 24 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-multizig', name: 'Zigzag Ribbon', d: 'M44 26 L154 52 L148 76 L72 96 L156 122 L146 146 L58 176 L46 152 L114 128 L42 104 L48 80 L114 60 L38 48 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-leaf', name: 'Leaf Stroke', d: 'M164 28 C176 78 154 144 102 168 C62 186 28 170 30 150 C34 102 82 42 164 28 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-ink-blot', name: 'Jagged Blot', d: 'M84 28 L112 44 L144 32 L152 68 L180 94 L152 122 L162 158 L124 156 L96 180 L76 152 L38 160 L48 122 L22 92 L54 70 L52 36 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-swoosh', name: 'Curved Swoosh', d: 'M22 138 C64 114 116 84 166 30 C180 42 182 64 168 84 C132 134 78 164 30 166 C18 162 16 146 22 138 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-banner', name: 'Brush Banner', d: 'M18 68 C68 56 136 58 184 68 L174 100 L186 132 C136 144 68 142 18 132 L28 100 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-arch', name: 'Arch Ribbon', d: 'M24 154 C24 72 60 30 100 30 C140 30 176 72 176 154 L140 154 C140 98 122 68 100 68 C78 68 60 98 60 154 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-whipped', name: 'Whipped Stroke', d: 'M28 112 C44 62 96 36 144 52 C176 64 182 106 158 136 C134 164 82 168 48 146 C34 136 24 126 28 112 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-wave', name: 'Flowing Wave', d: 'M18 102 C48 48 86 48 104 94 C122 140 154 140 182 88 L186 124 C156 176 118 176 98 128 C80 84 48 84 22 138 Z' },
    { packId: 'pack-ribbons', packName: 'Ribbons', id: 'rib-chevron', name: 'Painted Chevron', d: 'M26 146 L100 38 L174 146 L142 164 L100 98 L58 164 Z' },

    // --- PACK 6: GRUNGE CIRCLES & SPRAY DABS (14) ---
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-feathered-circle', name: 'Feathered Circle', d: 'M100 20 L114 26 L128 22 L140 34 L156 36 L162 52 L176 62 L174 78 L184 94 L176 110 L182 126 L168 138 L166 154 L150 162 L140 176 L124 174 L108 184 L92 176 L76 182 L64 168 L48 166 L40 150 L26 140 L28 124 L18 108 L26 92 L20 76 L34 64 L36 48 L52 40 L62 26 L78 28 L92 18 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-airbrush-dot', name: 'Airbrush Dot', d: 'M100 34 C138 34 166 62 166 100 C166 138 138 166 100 166 C62 166 34 138 34 100 C34 62 62 34 100 34 Z M30 56 A5 5 0 1 0 30 66 A5 5 0 1 0 30 56 Z M172 64 A6 6 0 1 0 172 76 A6 6 0 1 0 172 64 Z M158 164 A5 5 0 1 0 158 174 A5 5 0 1 0 158 164 Z M42 154 A4 4 0 1 0 42 162 A4 4 0 1 0 42 154 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-peanut', name: 'Peanut Blob', d: 'M122 24 C154 28 168 60 154 88 C144 108 134 114 132 132 C130 162 104 182 74 176 C44 170 30 140 44 112 C56 88 68 84 72 64 C76 36 96 20 122 24 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-donut', name: 'Donut Ring', d: 'M100 22 C146 20 180 54 178 102 C176 148 144 180 98 178 C52 176 20 144 22 98 C24 52 56 24 100 22 Z M100 66 C80 66 66 80 66 100 C66 120 80 134 100 134 C120 134 134 120 134 100 C134 80 120 66 100 66 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-star-splash', name: 'Star Splash', d: 'M98 20 L114 72 L166 54 L132 98 L178 132 L124 134 L126 182 L94 142 L50 172 L68 122 L20 106 L68 84 L54 36 L92 66 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-diag-swipes', name: 'Diagonal Swipes', d: 'M116 24 L144 48 L56 146 L28 122 Z M152 56 L178 80 L90 178 L64 154 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-square-dab', name: 'Square Dab', d: 'M36 32 L68 26 L102 34 L138 26 L168 36 L174 72 L166 108 L174 142 L162 172 L126 168 L92 176 L56 168 L30 160 L34 124 L26 88 L32 54 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-oval', name: 'Distressed Oval', d: 'M100 32 C148 30 182 60 180 102 C178 144 144 170 98 168 C52 166 18 138 20 98 C22 58 54 34 100 32 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-splat-ring', name: 'Splatter Ring', d: 'M100 18 C148 18 182 54 182 100 C182 146 148 182 100 182 C52 182 18 146 18 100 C18 54 52 18 100 18 Z M100 50 C72 50 50 72 50 100 C50 128 72 150 100 150 C128 150 150 128 150 100 C150 72 128 50 100 50 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-dry-brush', name: 'Dry Brush', d: 'M22 44 H178 V68 H22 Z M28 78 H172 V102 H28 Z M18 112 H182 V136 H18 Z M32 146 H168 V166 H32 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-ink-burst', name: 'Ink Burst', d: 'M100 24 L112 66 L152 38 L128 78 L176 82 L134 106 L168 144 L120 128 L114 176 L92 134 L52 164 L72 120 L24 114 L66 92 L36 52 L84 72 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-chalk-circle', name: 'Chalk Circle', d: 'M100 24 C144 24 176 56 176 100 C176 144 144 176 100 176 C56 176 24 144 24 100 C24 56 56 24 100 24 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-grit-tri', name: 'Grit Triangle', d: 'M100 20 L124 68 L148 116 L176 172 L130 168 L84 174 L24 170 L54 116 L76 68 Z' },
    { packId: 'pack-grunge', packName: 'Grunge', id: 'grg-torn-patch', name: 'Torn Patch', d: 'M26 38 L44 28 L66 38 L88 26 L112 36 L136 26 L160 36 L174 28 L174 162 L156 172 L134 162 L110 174 L86 164 L62 174 L40 162 L26 172 Z' }
  ];

  // =========================================================================
  // 2. OFFLINE SCENIC PRESET PHOTOS (ZERO CORS / ALWAYS WORKS)
  // =========================================================================
  function createPresetPhotos() {
    const defs = [
      { id: 'alpine', name: 'Alpine Sunset', stops: ['#0f172a', '#312e81', '#f43f5e', '#fb923c'] },
      { id: 'ocean', name: 'Ocean Glow', stops: ['#1e1b4b', '#be185d', '#f97316', '#0f172a'] },
      { id: 'aurora', name: 'Aurora Night', stops: ['#020617', '#0f172a', '#0d9488', '#34d399'] },
      { id: 'forest', name: 'Misty Forest', stops: ['#064e3b', '#0f766e', '#14b8a6', '#042f2e'] },
      { id: 'desert', name: 'Golden Dunes', stops: ['#451a03', '#b45309', '#f59e0b', '#fef3c7'] }
    ];
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = 540;
    const ctx = c.getContext('2d');
    return defs.map((d, idx) => {
      const g = ctx.createLinearGradient(0, 0, idx % 2 ? 960 : 0, 540);
      d.stops.forEach((col, i) => g.addColorStop(i / (d.stops.length - 1), col));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 960, 540);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.moveTo(0, 540);
      ctx.lineTo(0, 360);
      ctx.lineTo(240, 210 + idx * 14);
      ctx.lineTo(470, 330);
      ctx.lineTo(710, 175 + idx * 10);
      ctx.lineTo(960, 310);
      ctx.lineTo(960, 540);
      ctx.closePath();
      ctx.fill();
      return { id: d.id, name: d.name, url: c.toDataURL('image/jpeg', 0.88) };
    });
  }

  // =========================================================================
  // 3. SELF-CONTAINED STYLES (MATCHES KAAKITHAM RIBBON UI)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('kk-masks-v2-css')) return;
    const style = document.createElement('style');
    style.id = 'kk-masks-v2-css';
    style.textContent = `
      .kk-ribbon-mask-btn {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 4px 10px; margin: 0 4px; border-radius: 7px;
        border: 1px solid #fed7aa; background: #fff7ed; color: #c2410c;
        font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
        cursor: pointer; transition: all .15s ease; vertical-align: middle;
        white-space: nowrap;
      }
      .kk-ribbon-mask-btn:hover { background: #ffedd5; border-color: #fb923c; }
      .kk-ribbon-mask-btn svg { width: 14px; height: 14px; flex-shrink: 0; }

      .kk-side-mask-card {
        margin: 8px 0; padding: 10px; border-radius: 10px;
        background: linear-gradient(135deg, #eef2ff 0%, #fff7ed 100%);
        border: 1px solid #c7d2fe; display: flex; flex-direction: column; gap: 6px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .kk-side-mask-card button {
        width: 100%; padding: 7px 10px; border: none; border-radius: 7px;
        background: #4f46e5; color: #fff; font: 600 12px/1 system-ui, sans-serif;
        cursor: pointer;
      }
      .kk-side-mask-card button:hover { background: #4338ca; }

      .kk-mask-toast {
        position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
        z-index: 100001; background: #0f172a; color: #f8fafc;
        padding: 9px 16px; border-radius: 999px; font: 600 12px/1 system-ui, sans-serif;
        box-shadow: 0 10px 25px rgba(0,0,0,0.3); pointer-events: none;
      }

      .kk-studio-overlay {
        position: fixed; inset: 0; z-index: 100000;
        background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
        display: none; align-items: center; justify-content: center; padding: 16px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .kk-studio-overlay.open { display: flex; }
      .kk-studio-dialog {
        width: 100%; max-width: 1120px; height: min(88vh, 720px);
        background: #ffffff; color: #0f172a; border-radius: 16px;
        border: 1px solid #e2e8f0; box-shadow: 0 24px 60px rgba(15,23,42,0.35);
        display: flex; flex-direction: column; overflow: hidden;
      }
      .kk-studio-head {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 12px 18px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
        flex-wrap: wrap;
      }
      .kk-studio-brand { display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 14px; }
      .kk-studio-tabs {
        display: flex; gap: 6px; background: #e2e8f0; padding: 3px; border-radius: 10px;
      }
      .kk-studio-tab {
        border: none; background: transparent; color: #475569; padding: 6px 12px;
        border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .kk-studio-tab.active { background: #ffffff; color: #4f46e5; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
      .kk-studio-close {
        border: 1px solid #e2e8f0; background: #fff; color: #64748b;
        width: 30px; height: 30px; border-radius: 8px; font-size: 18px; cursor: pointer;
      }
      .kk-studio-close:hover { background: #fee2e2; color: #dc2626; border-color: #fecaca; }

      .kk-studio-body {
        flex: 1; min-height: 0; display: grid;
        grid-template-columns: 280px 1fr 250px;
      }
      @media (max-width: 920px) {
        .kk-studio-body { grid-template-columns: 1fr; overflow-y: auto; }
      }
      .kk-studio-left {
        border-right: 1px solid #e2e8f0; padding: 12px; display: flex;
        flex-direction: column; gap: 8px; min-height: 0; background: #f8fafc;
      }
      .kk-search-input {
        width: 100%; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 8px;
        font-size: 12px; outline: none; box-sizing: border-box;
      }
      .kk-search-input:focus { border-color: #4f46e5; }
      .kk-pack-pills { display: flex; flex-wrap: wrap; gap: 4px; }
      .kk-pack-pill {
        border: 1px solid #cbd5e1; background: #fff; color: #475569;
        padding: 3px 7px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;
      }
      .kk-pack-pill.active { background: #4f46e5; border-color: #4f46e5; color: #fff; }
      .kk-shape-grid {
        flex: 1; overflow-y: auto; display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; align-content: start;
      }
      .kk-shape-tile {
        aspect-ratio: 1 / 1; border: 1px solid #e2e8f0; border-radius: 9px;
        background: #ffffff; padding: 6px; cursor: pointer; display: flex;
        align-items: center; justify-content: center; transition: all .12s;
      }
      .kk-shape-tile:hover { border-color: #818cf8; background: #eef2ff; }
      .kk-shape-tile.selected { border: 2px solid #4f46e5; background: #e0e7ff; }
      .kk-shape-tile svg { width: 100%; height: 100%; fill: #1e293b; }

      .kk-studio-stage {
        background: #0f172a; padding: 18px; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 10px; position: relative;
      }
      .kk-stage-frame {
        width: 100%; max-width: 560px; aspect-ratio: 16 / 9;
        background: #1e293b; border-radius: 10px; overflow: hidden;
        box-shadow: 0 16px 36px rgba(0,0,0,0.45); position: relative;
      }
      .kk-stage-frame svg { width: 100%; height: 100%; display: block; }

      .kk-studio-right {
        border-left: 1px solid #e2e8f0; padding: 12px; overflow-y: auto;
        display: flex; flex-direction: column; gap: 10px; background: #ffffff;
        font-size: 12px;
      }
      .kk-ctrl-group { display: flex; flex-direction: column; gap: 4px; }
      .kk-ctrl-group label { font-weight: 700; color: #334155; font-size: 11px; }
      .kk-ctrl-group input[type="text"], .kk-ctrl-group select {
        width: 100%; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 7px;
        font-size: 12px; box-sizing: border-box;
      }
      .kk-photo-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
      .kk-photo-thumb {
        aspect-ratio: 16/10; border-radius: 5px; overflow: hidden; padding: 0;
        border: 2px solid transparent; cursor: pointer;
      }
      .kk-photo-thumb.active { border-color: #4f46e5; }
      .kk-photo-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

      .kk-studio-foot {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 18px; background: #f8fafc; border-top: 1px solid #e2e8f0;
        flex-wrap: wrap;
      }
      .kk-btn {
        padding: 7px 13px; border-radius: 8px; font-size: 12px; font-weight: 700;
        cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
      }
      .kk-btn:hover { background: #f1f5f9; }
      .kk-btn-primary { background: #4f46e5; border-color: #4f46e5; color: #fff; }
      .kk-btn-primary:hover { background: #4338ca; }
      .kk-btn-accent { background: #ea580c; border-color: #ea580c; color: #fff; }
      .kk-btn-accent:hover { background: #c2410c; }

      .kk-inserted-mask {
        position: absolute; z-index: 10005; user-select: none; pointer-events: auto;
        box-sizing: border-box; cursor: move;
        border: 2px solid transparent; border-radius: 6px;
        transition: border-color .12s ease;
      }
      .kk-inserted-mask.kk-full-slide {
        left: 0 !important; top: 0 !important; width: 100% !important; height: 100% !important;
        border-radius: inherit; cursor: default;
      }
      .kk-inserted-mask svg {
        width: 100%; height: 100%; display: block; pointer-events: none;
      }
      .kk-inserted-mask:hover,
      .kk-inserted-mask.kk-selected {
        border-color: #4f46e5;
      }
      .kk-inserted-mask .kk-mask-actions {
        position: absolute; top: -34px; left: 50%; transform: translateX(-50%);
        display: none; align-items: center; gap: 3px; z-index: 10010;
        background: rgba(15, 23, 42, 0.94); padding: 4px 6px; border-radius: 8px;
        box-shadow: 0 6px 18px rgba(0,0,0,0.28); white-space: nowrap;
      }
      .kk-inserted-mask.kk-full-slide .kk-mask-actions {
        top: 10px; right: 10px; left: auto; transform: none;
      }
      .kk-inserted-mask.kk-near-top:not(.kk-full-slide) .kk-mask-actions {
        top: 8px;
      }
      .kk-inserted-mask:hover .kk-mask-actions,
      .kk-inserted-mask.kk-selected .kk-mask-actions {
        display: flex;
      }
      .kk-inserted-mask .kk-act-btn {
        border: none; background: rgba(255, 255, 255, 0.14); color: #f8fafc;
        padding: 4px 7px; border-radius: 5px; font: 600 10px/1 system-ui, sans-serif;
        cursor: pointer; transition: background .12s ease;
      }
      .kk-inserted-mask .kk-act-btn:hover { background: #4f46e5; }
      .kk-inserted-mask .kk-act-btn.danger { background: #ef4444; }
      .kk-inserted-mask .kk-act-btn.danger:hover { background: #dc2626; }

      .kk-resize-handle {
        position: absolute; width: 11px; height: 11px; border-radius: 50%;
        background: #ffffff; border: 2px solid #4f46e5; z-index: 35;
        display: none; box-shadow: 0 1px 4px rgba(0,0,0,0.25);
      }
      .kk-inserted-mask:not(.kk-full-slide):hover .kk-resize-handle,
      .kk-inserted-mask:not(.kk-full-slide).kk-selected .kk-resize-handle {
        display: block;
      }
      .kk-resize-handle.nw { top: -6px; left: -6px; cursor: nwse-resize; }
      .kk-resize-handle.ne { top: -6px; right: -6px; cursor: nesw-resize; }
      .kk-resize-handle.sw { bottom: -6px; left: -6px; cursor: nesw-resize; }
      .kk-resize-handle.se { bottom: -6px; right: -6px; cursor: nwse-resize; }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 4. STATE & SVG BUILDERS FOR ALL 3 TEMPLATES
  // =========================================================================
  const PRESET_PHOTOS = createPresetPhotos();

  const state = {
    mode: 1,
    pack: 'all',
    search: '',
    shapeId: 'blob-splatter',
    photoUrl: PRESET_PHOTOS[0].url,
    innerShadow: true,
    shadowBlur: 12,
    wipeProgress: 1,
    pillPreset: 'classic',
    pillAngle: -38,
    splitHeadline: 'WINTER',
    splitCurve: 130,
    splitMaskColor: '#ffffff',
    slideBg: '#0f172a',
    titleText: 'CREATIVE FLOW'
  };

  function getShape() {
    return SHAPE_LIBRARY.find(s => s.id === state.shapeId) || SHAPE_LIBRARY[0];
  }

  function esc(str) {
    return String(str || '').replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'kk-mask-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  function buildActiveSvg(uid, forceComplete, preserveMode) {
    const id = uid || ('kk' + Math.random().toString(36).slice(2, 8));
    const shape = getShape();
    const par = preserveMode || 'xMidYMid slice';

    if (state.mode === 1) {
      const wipeW = 480 * (forceComplete ? 1 : state.wipeProgress);
      const clipW = (state.wipeProgress === 0 && !forceComplete) ? 0 : Math.max(0, wipeW + 20);
      return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="${par}">
        <defs>
          <clipPath id="${id}-clip">
            <path fill-rule="evenodd" d="${shape.d}" transform="translate(690,120) scale(2.4)"/>
          </clipPath>
          <clipPath id="${id}-wipe">
            <rect x="680" y="110" width="${clipW}" height="500"/>
          </clipPath>
          <filter id="${id}-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feComponentTransfer in="SourceAlpha"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>
            <feGaussianBlur stdDeviation="${state.shadowBlur}"/>
            <feOffset dx="7" dy="7" result="ob"/>
            <feFlood flood-color="#000" flood-opacity="0.65"/>
            <feComposite in2="ob" operator="in"/>
            <feComposite in2="SourceAlpha" operator="in"/>
            <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode/></feMerge>
          </filter>
        </defs>
        <rect width="1280" height="720" fill="${state.slideBg}"/>
        <g transform="translate(90,260)">
          <rect width="56" height="6" rx="3" fill="#6366f1"/>
          <text y="64" fill="#f8fafc" font-size="60" font-weight="900" font-family="system-ui,sans-serif">${esc(state.titleText)}</text>
          <text y="112" fill="#94a3b8" font-size="24" font-family="system-ui,sans-serif">SVG Brush Photo Mask + Inner Shadow + Wipe</text>
        </g>
        <g clip-path="url(#${id}-wipe)">
          <g ${state.innerShadow ? `filter="url(#${id}-shadow)"` : ''}>
            <g clip-path="url(#${id}-clip)">
              <image href="${state.photoUrl}" x="620" y="80" width="620" height="560" preserveAspectRatio="xMidYMid slice"/>
            </g>
          </g>
        </g>
      </svg>`;
    }

    if (state.mode === 2) {
      const tf = `translate(880,360) rotate(${state.pillAngle}) translate(-175,0)`;
      let pills = '';
      if (state.pillPreset === 'classic') {
        pills = `
          <rect x="0" y="-150" width="66" height="310" rx="33" transform="${tf}"/>
          <rect x="86" y="-220" width="66" height="420" rx="33" transform="${tf}"/>
          <rect x="172" y="-155" width="66" height="360" rx="33" transform="${tf}"/>
          <rect x="258" y="-200" width="66" height="270" rx="33" transform="${tf}"/>
          <circle cx="33" cy="200" r="30" transform="${tf}"/>
          <circle cx="291" cy="112" r="30" transform="${tf}"/>`;
      } else if (state.pillPreset === 'cascading') {
        for (let i = 0; i < 5; i++) {
          pills += `<rect x="${i * 82}" y="${-210 + i * 38}" width="64" height="${350 - i * 16}" rx="32" transform="${tf}"/>`;
        }
      } else {
        pills = `
          <rect x="0" y="-110" width="68" height="240" rx="34" transform="${tf}"/>
          <circle cx="34" cy="-165" r="30" transform="${tf}"/>
          <rect x="88" y="-200" width="68" height="400" rx="34" transform="${tf}"/>
          <rect x="176" y="-130" width="68" height="230" rx="34" transform="${tf}"/>
          <circle cx="210" cy="145" r="32" transform="${tf}"/>
          <rect x="264" y="-180" width="68" height="300" rx="34" transform="${tf}"/>`;
      }
      return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="${par}">
        <defs>
          <clipPath id="${id}-pills">
            ${pills}
          </clipPath>
        </defs>
        <rect width="1280" height="720" fill="${state.slideBg}"/>
        <g transform="translate(84,250)">
          <text fill="#14b8a6" font-size="16" font-weight="800" letter-spacing="3" font-family="system-ui,sans-serif">MODERN LAYOUT</text>
          <text y="62" fill="#f8fafc" font-size="52" font-weight="900" font-family="system-ui,sans-serif">${esc(state.titleText)}</text>
          <text y="110" fill="#94a3b8" font-size="22" font-family="system-ui,sans-serif">Grouped diagonal pills filled with one continuous photo.</text>
        </g>
        <g clip-path="url(#${id}-pills)">
          <image href="${state.photoUrl}" x="460" y="0" width="840" height="720" preserveAspectRatio="xMidYMid slice"/>
        </g>
      </svg>`;
    }

    const d = state.splitCurve;
    const curve = `M 635 0 C ${635 - d} 220, ${635 + d} 500, 635 720 L 1280 720 L 1280 0 Z`;
    const head = (state.splitHeadline || 'WINTER').toUpperCase();
    return `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="${par}">
      <defs>
        <mask id="${id}-split">
          <rect width="1280" height="720" fill="black"/>
          <path d="${curve}" fill="white"/>
          <text x="640" y="345" text-anchor="middle" fill="black" font-size="164" font-weight="900" letter-spacing="10" font-family="system-ui,sans-serif">${esc(head)}</text>
        </mask>
      </defs>
      <image href="${state.photoUrl}" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>
      <text x="640" y="345" text-anchor="middle" fill="${state.splitMaskColor}" font-size="164" font-weight="900" letter-spacing="10" font-family="system-ui,sans-serif">${esc(head)}</text>
      <rect width="1280" height="720" fill="${state.splitMaskColor}" mask="url(#${id}-split)"/>
      <text x="745" y="455" fill="#475569" font-size="22" font-weight="600" font-family="system-ui,sans-serif">Curved Split-Text Mask Template</text>
    </svg>`;
  }

  function buildShapeOnlySvg(uid) {
    const id = uid || ('kks' + Math.random().toString(36).slice(2, 8));
    const shape = getShape();

    if (state.mode === 1) {
      return `<svg viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
        <defs>
          <clipPath id="${id}-clip">
            <path fill-rule="evenodd" d="${shape.d}" transform="translate(10,10)"/>
          </clipPath>
          <filter id="${id}-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feComponentTransfer in="SourceAlpha"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>
            <feGaussianBlur stdDeviation="${Math.max(2, state.shadowBlur * 0.45)}"/>
            <feOffset dx="3" dy="3" result="ob"/>
            <feFlood flood-color="#000" flood-opacity="0.6"/>
            <feComposite in2="ob" operator="in"/>
            <feComposite in2="SourceAlpha" operator="in"/>
            <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode/></feMerge>
          </filter>
        </defs>
        <g ${state.innerShadow ? `filter="url(#${id}-shadow)"` : ''}>
          <g clip-path="url(#${id}-clip)">
            <image href="${state.photoUrl}" x="0" y="0" width="220" height="220" preserveAspectRatio="xMidYMid slice"/>
          </g>
        </g>
      </svg>`;
    }

    if (state.mode === 2) {
      const tf = `translate(300,300) rotate(${state.pillAngle}) translate(-165,0)`;
      let pills = '';
      if (state.pillPreset === 'classic') {
        pills = `
          <rect x="0" y="-140" width="62" height="290" rx="31" transform="${tf}"/>
          <rect x="82" y="-200" width="62" height="390" rx="31" transform="${tf}"/>
          <rect x="164" y="-145" width="62" height="340" rx="31" transform="${tf}"/>
          <rect x="246" y="-185" width="62" height="250" rx="31" transform="${tf}"/>
          <circle cx="31" cy="185" r="28" transform="${tf}"/>
          <circle cx="277" cy="105" r="28" transform="${tf}"/>`;
      } else if (state.pillPreset === 'cascading') {
        for (let i = 0; i < 5; i++) {
          pills += `<rect x="${i * 76}" y="${-195 + i * 34}" width="60" height="${325 - i * 16}" rx="30" transform="${tf}"/>`;
        }
      } else {
        pills = `
          <rect x="0" y="-105" width="64" height="225" rx="32" transform="${tf}"/>
          <circle cx="32" cy="-155" r="28" transform="${tf}"/>
          <rect x="82" y="-190" width="64" height="375" rx="32" transform="${tf}"/>
          <rect x="164" y="-120" width="64" height="215" rx="32" transform="${tf}"/>
          <circle cx="196" cy="135" r="30" transform="${tf}"/>
          <rect x="246" y="-170" width="64" height="280" rx="32" transform="${tf}"/>`;
      }
      return `<svg viewBox="0 0 600 600" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
        <defs><clipPath id="${id}-pills">${pills}</clipPath></defs>
        <g clip-path="url(#${id}-pills)">
          <image href="${state.photoUrl}" x="0" y="0" width="600" height="600" preserveAspectRatio="xMidYMid slice"/>
        </g>
      </svg>`;
    }

    return buildActiveSvg(id, true, 'xMidYMid meet');
  }

  // =========================================================================
  // 5. PERSISTENT PER-SLIDE STORE + ADJUSTABLE SHAPE INSERTION & EXPORTS
  // =========================================================================
  let lastSelectedSlideIndex = -1;
  let lastClickedSlideEl = null;
  const slideItemsStore = new Map();
  let syncTimer = null;
  let overlayEl = null;

  function getPptWorkspaceRoot() {
    const root = document.getElementById('kkt-ppt-root');
    if (!root || !isElementVisible(root)) return null;
    return root;
  }

  function findAllSlideContainers() {
    const pptRoot = getPptWorkspaceRoot();
    if (pptRoot) {
      const inners = Array.from(pptRoot.querySelectorAll('.kkt-ppt-fit-box > .kkt-ppt-fit-inner'));
      if (inners.length > 0) return inners;
    }

    const found = [];
    const seen = new Set();

    function addCandidate(el) {
      if (!el || seen.has(el)) return;
      if (overlayEl && overlayEl.contains(el)) return;
      if (!isElementVisible(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 340 || r.height < 200 || r.width > 1800 || r.height > 1200) return;
      for (const existing of found) {
        if (existing.contains(el) || el.contains(existing)) return;
      }
      seen.add(el);
      found.push(el);
    }

    const selectors = [
      '.ppt-slide-canvas',
      '.ppt-slide',
      '.slide-canvas',
      '.slide-page',
      '.slide-card',
      '[data-slide-index]'
    ];
    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach((el) => {
        if (el.closest('.welcome-studio, #welcomeStudio, #studioHub, .tool-panel')) return;
        addCandidate(el);
      });
    });

    return found;
  }

  function getSidebarSelectedSlideIndex() {
    const labels = Array.from(document.querySelectorAll('div, span, button'))
      .filter(el => el.childElementCount === 0 && /^Slide\s+\d+\b/i.test((el.textContent || '').trim()));

    for (const lbl of labels) {
      const m = lbl.textContent.trim().match(/^Slide\s+(\d+)\b/i);
      if (!m) continue;
      const idx = parseInt(m[1], 10) - 1;
      let p = lbl;
      for (let i = 0; i < 4 && p && p !== document.body; i++) {
        const cls = (p.className || '').toString().toLowerCase();
        if (/\b(active|selected|current|is-active)\b/.test(cls) || p.getAttribute('aria-selected') === 'true') {
          return idx;
        }
        const bc = getComputedStyle(p).borderColor || '';
        if (/rgb\(\s*(59|79|99|109|124|129|139)\s*,/.test(bc)) {
          return idx;
        }
        p = p.parentElement;
      }
    }
    return -1;
  }

  function findActiveSlideContainer(preferLast) {
    const slides = findAllSlideContainers();
    if (slides.length === 0) return null;
    if (preferLast) return slides[slides.length - 1];

    const pptRoot = getPptWorkspaceRoot();
    if (pptRoot) {
      // 1. Single-slide mode: pick the visible fit-box's inner canvas directly
      const visibleInners = slides.filter(el => {
        const box = el.closest('.kkt-ppt-fit-box');
        return box && !box.classList.contains('kkt-ppt-slide-hidden');
      });
      if (visibleInners.length === 1) return visibleInners[0];

      // 2. Read active index from PPT Workspace meta badge ("Slide X / Y") or active thumbnail
      const meta = pptRoot.querySelector('.kkt-ppt-meta');
      const m = meta && (meta.textContent || '').match(/Slide\s+(\d+)\s*\/\s*\d+/i);
      if (m) {
        const idx = parseInt(m[1], 10) - 1;
        if (idx >= 0 && slides[idx]) return slides[idx];
      }
      const thumbs = Array.from(document.querySelectorAll('.kkt-ppt-thumb'));
      const activeThumbIdx = thumbs.findIndex(t => t.classList.contains('kkt-ppt-thumb-active'));
      if (activeThumbIdx >= 0 && slides[activeThumbIdx]) return slides[activeThumbIdx];
    }

    const sideIdx = getSidebarSelectedSlideIndex();
    if (sideIdx >= 0 && slides[sideIdx]) return slides[sideIdx];
    if (lastSelectedSlideIndex >= 0 && slides[lastSelectedSlideIndex]) return slides[lastSelectedSlideIndex];
    if (lastClickedSlideEl && slides.includes(lastClickedSlideEl)) return lastClickedSlideEl;

    const marked = slides.find(el => /\b(active|selected|current)\b/i.test((el.className || '').toString()));
    if (marked) return marked;

    const midY = window.innerHeight / 2;
    let best = slides[0];
    let bestDist = Infinity;
    slides.forEach(el => {
      const r = el.getBoundingClientRect();
      const center = (r.top + r.bottom) / 2;
      const dist = Math.abs(center - midY);
      if (dist < bestDist) {
        bestDist = dist;
        best = el;
      }
    });
    return best;
  }

  function applyBoxGeometry(box, item) {
    box.classList.toggle('kk-full-slide', !!item.fullSlide);
    box.classList.toggle('kk-near-top', !item.fullSlide && item.top < 12);
    if (!item.fullSlide) {
      box.style.left = item.left + '%';
      box.style.top = item.top + '%';
      box.style.width = item.width + '%';
      box.style.height = item.height + '%';
    }
  }

  function clampItemBounds(item) {
    item.width = Math.max(10, Math.min(100, item.width));
    item.height = Math.max(10, Math.min(100, item.height));
    item.left = Math.min(96 - item.width * 0.2, Math.max(-item.width * 0.5, item.left));
    item.top = Math.min(96 - item.height * 0.2, Math.max(-item.height * 0.5, item.top));
  }

  function mountItemOnSlide(target, slideIndex, item) {
    if (!target) return;
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    if (target.querySelector(`[data-kk-item-id="${item.id}"]`)) return;

    const box = document.createElement('div');
    box.className = 'kk-inserted-mask';
    box.setAttribute('data-kk-item-id', item.id);
    box.innerHTML = `
      ${item.svg}
      <div class="kk-mask-actions" data-html2canvas-ignore="true">
        <button type="button" class="kk-act-btn" data-align="left" title="Align Left">Left</button>
        <button type="button" class="kk-act-btn" data-align="center" title="Align Center">Center</button>
        <button type="button" class="kk-act-btn" data-align="right" title="Align Right">Right</button>
        <button type="button" class="kk-act-btn" data-align="top" title="Align Top">Top</button>
        <button type="button" class="kk-act-btn" data-align="bottom" title="Align Bottom">Bottom</button>
        <button type="button" class="kk-act-btn" data-align="full" title="Toggle Full Slide">${item.fullSlide ? 'Shape' : 'Full'}</button>
        <button type="button" class="kk-act-btn danger" data-align="delete" title="Remove">×</button>
      </div>
      <div data-html2canvas-ignore="true" class="kk-resize-handle nw" data-dir="nw"></div>
      <div data-html2canvas-ignore="true" class="kk-resize-handle ne" data-dir="ne"></div>
      <div data-html2canvas-ignore="true" class="kk-resize-handle sw" data-dir="sw"></div>
      <div data-html2canvas-ignore="true" class="kk-resize-handle se" data-dir="se"></div>
    `;
    applyBoxGeometry(box, item);

    box.querySelectorAll('.kk-act-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const act = btn.dataset.align;
        if (act === 'delete') {
          const list = slideItemsStore.get(slideIndex) || [];
          slideItemsStore.set(slideIndex, list.filter(x => x.id !== item.id));
          box.remove();
          return;
        }
        if (act === 'full') {
          item.fullSlide = !item.fullSlide;
          btn.textContent = item.fullSlide ? 'Shape' : 'Full';
          applyBoxGeometry(box, item);
          return;
        }
        item.fullSlide = false;
        const fullBtn = box.querySelector('[data-align="full"]');
        if (fullBtn) fullBtn.textContent = 'Full';
        if (act === 'left') { item.left = 3; }
        else if (act === 'center') { item.left = (100 - item.width) / 2; item.top = (100 - item.height) / 2; }
        else if (act === 'right') { item.left = 97 - item.width; }
        else if (act === 'top') { item.top = 4; }
        else if (act === 'bottom') { item.top = 96 - item.height; }
        clampItemBounds(item);
        applyBoxGeometry(box, item);
      });
    });

    box.addEventListener('mousedown', e => {
      try {
        document.querySelectorAll('.kk-inserted-mask.kk-selected').forEach(el => el.classList.remove('kk-selected'));
        box.classList.add('kk-selected');
        e.stopPropagation();

        const targetEl = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
        if (item.fullSlide || (targetEl && (targetEl.closest('.kk-mask-actions') || targetEl.closest('.kk-resize-handle')))) return;
        e.preventDefault();
        const parentRect = target.getBoundingClientRect();
        if (!parentRect.width || !parentRect.height) return;
        const startX = e.clientX, startY = e.clientY;
        const startLeft = item.left, startTop = item.top;

        const onMove = ev => {
          const dxPct = ((ev.clientX - startX) / parentRect.width) * 100;
          const dyPct = ((ev.clientY - startY) / parentRect.height) * 100;
          item.left = startLeft + dxPct;
          item.top = startTop + dyPct;
          clampItemBounds(item);
          applyBoxGeometry(box, item);
        };
        const onUp = () => {
          global.removeEventListener('mousemove', onMove);
          global.removeEventListener('mouseup', onUp);
        };
        global.addEventListener('mousemove', onMove);
        global.addEventListener('mouseup', onUp);
      } catch (err) {
        console.warn('[KaakithamShapeMasks] Drag error:', err);
      }
    });

    box.querySelectorAll('.kk-resize-handle').forEach(handle => {
      handle.addEventListener('mousedown', e => {
        try {
          if (item.fullSlide) return;
          e.preventDefault();
          e.stopPropagation();
          const dir = handle.dataset.dir;
          const parentRect = target.getBoundingClientRect();
          if (!parentRect.width || !parentRect.height) return;
          const startX = e.clientX, startY = e.clientY;
          const sL = item.left, sT = item.top, sW = item.width, sH = item.height;

          const onMove = ev => {
            const dxPct = ((ev.clientX - startX) / parentRect.width) * 100;
            const dyPct = ((ev.clientY - startY) / parentRect.height) * 100;
            const minSize = 10;
            if (dir.includes('e')) item.width = Math.max(minSize, sW + dxPct);
            if (dir.includes('s')) item.height = Math.max(minSize, sH + dyPct);
            if (dir.includes('w')) {
              const nw = Math.max(minSize, sW - dxPct);
              item.left = sL + (sW - nw);
              item.width = nw;
            }
            if (dir.includes('n')) {
              const nh = Math.max(minSize, sH - dyPct);
              item.top = sT + (sH - nh);
              item.height = nh;
            }
            clampItemBounds(item);
            applyBoxGeometry(box, item);
          };
          const onUp = () => {
            global.removeEventListener('mousemove', onMove);
            global.removeEventListener('mouseup', onUp);
          };
          global.addEventListener('mousemove', onMove);
          global.addEventListener('mouseup', onUp);
        } catch (err) {
          console.warn('[KaakithamShapeMasks] Resize error:', err);
        }
      });
    });

    target.appendChild(box);
  }

  function isPptModeActive() {
    const welcome = document.getElementById('welcomeStudio') || document.querySelector('.welcome-studio');
    if (welcome && getComputedStyle(welcome).display !== 'none' && welcome.offsetParent !== null) return false;
    const hub = document.getElementById('studioHub');
    if (hub && getComputedStyle(hub).display !== 'none' && hub.offsetParent !== null) return false;
    const badge = document.getElementById('modeBadge');
    const modeTxt = badge ? (badge.textContent || '').trim().toUpperCase() : '';
    if (modeTxt && modeTxt !== 'PPT') return false;
    return !!(getPptWorkspaceRoot() || document.querySelector('.ppt-slide, .ppt-slide-canvas'));
  }

  function cleanupStrayMasks() {
    document.querySelectorAll('.kk-inserted-mask').forEach((el) => {
      if (!el.closest('.ppt-slide, .ppt-slide-canvas, #kkt-ppt-root') || !isPptModeActive()) {
        el.remove();
      }
    });
  }

  function syncAllSlideMasks() {
    if (!isPptModeActive()) {
      cleanupStrayMasks();
      return;
    }
    if ((!getPptWorkspaceRoot() && isPptxViewerActive()) || slideItemsStore.size === 0) return;
    const slides = findAllSlideContainers();
    if (slides.length === 0) return;
    slideItemsStore.forEach((items, slideIndex) => {
      const slideEl = slides[slideIndex];
      if (!slideEl || !Array.isArray(items)) return;
      items.forEach(item => mountItemOnSlide(slideEl, slideIndex, item));
    });
  }

  function scheduleSyncSlides() {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(syncAllSlideMasks, 60);
  }

  function applyMaskToSlide(target, asFullSlide) {
    stopWipe();
    state.wipeProgress = 1;
    const slides = findAllSlideContainers();
    const slideIndex = target ? Math.max(0, slides.indexOf(target)) : -1;
    const useFull = asFullSlide === true;
    const svgMarkup = useFull ? buildActiveSvg(null, true) : buildShapeOnlySvg();
    global.dispatchEvent(new CustomEvent('kaakitham:insert-mask-svg', {
      detail: { mode: state.mode, shapeId: state.shapeId, svg: svgMarkup, target, fullSlide: useFull }
    }));

    if (target && slideIndex >= 0) {
      const list = slideItemsStore.get(slideIndex) || [];
      const filtered = useFull ? list.filter(x => !x.fullSlide) : list;
      if (useFull) {
        const oldFull = target.querySelector('.kk-inserted-mask.kk-full-slide');
        if (oldFull) oldFull.remove();
      }

      const item = {
        id: 'kk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        svg: svgMarkup,
        fullSlide: useFull,
        left: state.mode === 3 ? 12 : 52,
        top: state.mode === 3 ? 12 : 14,
        width: state.mode === 3 ? 76 : 40,
        height: state.mode === 3 ? 76 : 70
      };
      filtered.push(item);
      slideItemsStore.set(slideIndex, filtered);

      mountItemOnSlide(target, slideIndex, item);
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast(useFull ? `Applied full template to Slide ${slideIndex + 1}!` : `Placed adjustable shape on Slide ${slideIndex + 1}!`);
      closeModal();
    } else {
      copyActiveSvg();
      toast('Copied SVG to clipboard (paste onto slide)!');
    }
  }

  function insertIntoActiveSlide(asFullSlide) {
    applyMaskToSlide(findActiveSlideContainer(false), asFullSlide);
  }

  function insertAsNewSlide(asFullSlide) {
    const pptRoot = getPptWorkspaceRoot();
    const beforeCount = findAllSlideContainers().length;

    if (pptRoot && global.KaakithamPptWorkspace && typeof global.KaakithamPptWorkspace.addBlankSlide === 'function') {
      global.KaakithamPptWorkspace.addBlankSlide();
    } else {
      const addBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(el => {
        if (overlayEl && overlayEl.contains(el)) return false;
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        return t === '+ Slide' || t === '+ Add' || t === 'Add' || /^New Slide$/i.test(t);
      });
      if (!addBtn) {
        insertIntoActiveSlide(asFullSlide);
        return;
      }
      addBtn.click();
    }

    let tries = 0;
    const waitForNewSlide = () => {
      const slides = findAllSlideContainers();
      if (slides.length > beforeCount || tries >= 14) {
        syncAllSlideMasks();
        const target = pptRoot
          ? (findActiveSlideContainer(false) || slides[slides.length - 1])
          : (slides[slides.length - 1] || findActiveSlideContainer(true));
        lastSelectedSlideIndex = Math.max(0, slides.indexOf(target));
        applyMaskToSlide(target, asFullSlide);
      } else {
        tries++;
        setTimeout(waitForNewSlide, 80);
      }
    };
    setTimeout(waitForNewSlide, 120);
  }

  function copyActiveSvg() {
    const svg = buildActiveSvg(null, true);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(svg).then(() => toast('SVG copied to clipboard!')).catch(() => toast('Clipboard permission blocked.'));
    }
  }

  function downloadSelectedShapeSvg() {
    try {
      const shape = getShape();
      const code = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="500" height="500">\n  <title>${esc(shape.name)}</title>\n  <path fill="#1e293b" fill-rule="evenodd" d="${shape.d}"/>\n</svg>`;
      const blob = new Blob([code], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kaakitham-${shape.id}.svg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(`Downloaded ${shape.name}.svg`);
    } catch (err) {
      console.warn('[KaakithamShapeMasks] SVG download failed:', err);
      toast('Could not download SVG.');
    }
  }

  function downloadSlidePng() {
    try {
      const svgStr = buildActiveSvg(null, true);
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 1920; c.height = 1080;
          c.getContext('2d').drawImage(img, 0, 0, 1920, 1080);
          URL.revokeObjectURL(url);
          c.toBlob(b => {
            if (!b) { toast('PNG export failed.'); return; }
            const pngUrl = URL.createObjectURL(b);
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `kaakitham-template-mode${state.mode}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
            toast('Exported 1920×1080 Slide PNG!');
          }, 'image/png');
        } catch (err) {
          URL.revokeObjectURL(url);
          console.warn('[KaakithamShapeMasks] Canvas export failed:', err);
          toast('PNG export failed. Try a preset photo.');
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        toast('Could not render PNG. Try a preset photo.');
      };
      img.src = url;
    } catch (err) {
      console.warn('[KaakithamShapeMasks] PNG setup failed:', err);
      toast('Could not start PNG export.');
    }
  }

  let wipeAnimId = null;

  function stopWipe() {
    if (wipeAnimId) {
      cancelAnimationFrame(wipeAnimId);
      wipeAnimId = null;
    }
  }

  function playWipe() {
    stopWipe();
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / 950);
      state.wipeProgress = 1 - Math.pow(1 - t, 3);
      renderPreview();
      if (t < 1) wipeAnimId = requestAnimationFrame(tick);
      else wipeAnimId = null;
    }
    state.wipeProgress = 0;
    wipeAnimId = requestAnimationFrame(tick);
  }

  // =========================================================================
  // 6. STUDIO MODAL UI
  // =========================================================================
  function renderPreview() {
    if (!overlayEl) return;
    overlayEl.querySelector('#kk-stage-frame').innerHTML = buildActiveSvg('prev');
  }

  function renderGrid() {
    if (!overlayEl) return;
    const grid = overlayEl.querySelector('#kk-shape-grid');
    const q = state.search.trim().toLowerCase();
    const list = SHAPE_LIBRARY.filter(s =>
      (state.pack === 'all' || s.packId === state.pack) &&
      (!q || s.name.toLowerCase().includes(q) || s.packName.toLowerCase().includes(q))
    );
    grid.innerHTML = list.map(s => `
      <button type="button" class="kk-shape-tile ${s.id === state.shapeId ? 'selected' : ''}" data-id="${s.id}" title="${s.name} (${s.packName})">
        <svg viewBox="0 0 200 200"><path fill-rule="evenodd" d="${s.d}"/></svg>
      </button>
    `).join('');
    grid.querySelectorAll('.kk-shape-tile').forEach(btn => {
      btn.addEventListener('click', () => {
        state.shapeId = btn.dataset.id;
        if (state.mode !== 1) setMode(1);
        renderGrid();
        renderPreview();
      });
    });
  }

  function setMode(m) {
    state.mode = Number(m);
    if (!overlayEl) return;
    overlayEl.querySelectorAll('.kk-studio-tab').forEach(t => {
      t.classList.toggle('active', Number(t.dataset.mode) === state.mode);
    });
    overlayEl.querySelector('#kk-ctrl-m1').style.display = state.mode === 1 ? 'flex' : 'none';
    overlayEl.querySelector('#kk-ctrl-m2').style.display = state.mode === 2 ? 'flex' : 'none';
    overlayEl.querySelector('#kk-ctrl-m3').style.display = state.mode === 3 ? 'flex' : 'none';
    overlayEl.querySelector('#kk-play-wipe').style.display = state.mode === 1 ? 'inline-block' : 'none';
    renderPreview();
  }

  function buildModal() {
    if (overlayEl) return;
    overlayEl = document.createElement('div');
    overlayEl.className = 'kk-studio-overlay';
    overlayEl.innerHTML = `
      <div class="kk-studio-dialog" role="dialog" aria-label="Kaakitham Shapes and Mask Templates">
        <div class="kk-studio-head">
          <div class="kk-studio-brand">
            <span style="color:#ea580c">◈</span>
            <span>Kaakitham Brush Shapes & Templates (96)</span>
          </div>
          <div class="kk-studio-tabs">
            <button type="button" class="kk-studio-tab active" data-mode="1">1. SVG Photo Mask</button>
            <button type="button" class="kk-studio-tab" data-mode="2">2. Pill Collage</button>
            <button type="button" class="kk-studio-tab" data-mode="3">3. Split-Text Curve</button>
          </div>
          <button type="button" class="kk-studio-close" aria-label="Close">×</button>
        </div>

        <div class="kk-studio-body">
          <div class="kk-studio-left">
            <input id="kk-shape-search" class="kk-search-input" type="text" placeholder="Search 96 shapes (A, ring, splatter)..." />
            <div class="kk-pack-pills">
              <button type="button" class="kk-pack-pill active" data-pack="all">All (96)</button>
              <button type="button" class="kk-pack-pill" data-pack="pack-alphabet">A–Z</button>
              <button type="button" class="kk-pack-pill" data-pack="pack-geometric">Geometric</button>
              <button type="button" class="kk-pack-pill" data-pack="pack-blobs">Blobs</button>
              <button type="button" class="kk-pack-pill" data-pack="pack-scribbles">Scribbles</button>
              <button type="button" class="kk-pack-pill" data-pack="pack-ribbons">Ribbons</button>
              <button type="button" class="kk-pack-pill" data-pack="pack-grunge">Grunge</button>
            </div>
            <div id="kk-shape-grid" class="kk-shape-grid"></div>
          </div>

          <div class="kk-studio-stage">
            <div id="kk-stage-frame" class="kk-stage-frame"></div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" id="kk-play-wipe" class="kk-btn kk-btn-accent">▶ Play Wipe (From Left)</button>
            </div>
          </div>

          <div class="kk-studio-right">
            <div class="kk-ctrl-group">
              <label>Photo Fill / Background</label>
              <div id="kk-photo-row" class="kk-photo-row"></div>
              <input id="kk-photo-upload" type="file" accept="image/*" style="font-size:11px;margin-top:4px;" />
            </div>

            <div id="kk-ctrl-m1" style="display:flex;flex-direction:column;gap:10px;">
              <div class="kk-ctrl-group">
                <label>Slide Title</label>
                <input id="kk-m1-title" type="text" value="CREATIVE FLOW" />
              </div>
              <div class="kk-ctrl-group">
                <label><input id="kk-m1-shadow" type="checkbox" checked /> Recessed Inner Shadow</label>
                <input id="kk-m1-blur" type="range" min="0" max="28" value="12" />
              </div>
            </div>

            <div id="kk-ctrl-m2" style="display:none;flex-direction:column;gap:10px;">
              <div class="kk-ctrl-group">
                <label>Collage Layout</label>
                <select id="kk-m2-preset">
                  <option value="classic">Classic Diagonal</option>
                  <option value="cascading">Cascading Bars</option>
                  <option value="cluster">Modern Cluster</option>
                </select>
              </div>
              <div class="kk-ctrl-group">
                <label>Diagonal Angle</label>
                <input id="kk-m2-angle" type="range" min="-60" max="60" value="-38" />
              </div>
            </div>

            <div id="kk-ctrl-m3" style="display:none;flex-direction:column;gap:10px;">
              <div class="kk-ctrl-group">
                <label>Cutout Headline</label>
                <input id="kk-m3-head" type="text" value="WINTER" maxlength="12" />
              </div>
              <div class="kk-ctrl-group">
                <label>S-Curve Depth</label>
                <input id="kk-m3-curve" type="range" min="30" max="220" value="130" />
              </div>
              <div class="kk-ctrl-group">
                <label>Mask Color</label>
                <input id="kk-m3-color" type="color" value="#ffffff" />
              </div>
            </div>
          </div>
        </div>

        <div class="kk-studio-foot">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="kk-dl-shape" class="kk-btn">Download Shape SVG</button>
            <button type="button" id="kk-dl-png" class="kk-btn">Export Slide PNG</button>
            <button type="button" id="kk-copy-svg" class="kk-btn">Copy SVG</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="kk-insert-new-slide" class="kk-btn kk-btn-accent">+ New Slide</button>
            <button type="button" id="kk-insert-full" class="kk-btn">Full Slide</button>
            <button type="button" id="kk-insert-slide" class="kk-btn kk-btn-primary">+ Place Adjustable Shape</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    overlayEl.querySelector('.kk-studio-close').addEventListener('click', closeModal);
    overlayEl.addEventListener('click', e => { if (e.target === overlayEl) closeModal(); });
    overlayEl.querySelectorAll('.kk-studio-tab').forEach(t => t.addEventListener('click', () => setMode(t.dataset.mode)));
    overlayEl.querySelector('#kk-shape-search').addEventListener('input', e => { state.search = e.target.value; renderGrid(); });
    overlayEl.querySelectorAll('.kk-pack-pill').forEach(p => {
      p.addEventListener('click', () => {
        state.pack = p.dataset.pack;
        overlayEl.querySelectorAll('.kk-pack-pill').forEach(x => x.classList.remove('active'));
        p.classList.add('active');
        renderGrid();
      });
    });

    const photoRow = overlayEl.querySelector('#kk-photo-row');
    photoRow.innerHTML = PRESET_PHOTOS.map((p, i) => `
      <button type="button" class="kk-photo-thumb ${i === 0 ? 'active' : ''}" data-url="${p.url}" title="${p.name}">
        <img src="${p.url}" alt="${p.name}" />
      </button>
    `).join('');
    photoRow.querySelectorAll('.kk-photo-thumb').forEach(b => {
      b.addEventListener('click', () => {
        photoRow.querySelectorAll('.kk-photo-thumb').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.photoUrl = b.dataset.url;
        renderPreview();
      });
    });

    overlayEl.querySelector('#kk-photo-upload').addEventListener('change', e => {
      try {
        const f = e.target.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = ev => {
          photoRow.querySelectorAll('.kk-photo-thumb').forEach(x => x.classList.remove('active'));
          state.photoUrl = ev.target.result;
          renderPreview();
        };
        r.onerror = () => toast('Could not read image file.');
        r.readAsDataURL(f);
      } catch (err) {
        console.warn('[KaakithamShapeMasks] Upload error:', err);
        toast('Image upload failed.');
      }
    });

    overlayEl.querySelector('#kk-m1-title').addEventListener('input', e => { state.titleText = e.target.value; renderPreview(); });
    overlayEl.querySelector('#kk-m1-shadow').addEventListener('change', e => { state.innerShadow = e.target.checked; renderPreview(); });
    overlayEl.querySelector('#kk-m1-blur').addEventListener('input', e => { state.shadowBlur = Number(e.target.value); renderPreview(); });
    overlayEl.querySelector('#kk-m2-preset').addEventListener('change', e => { state.pillPreset = e.target.value; renderPreview(); });
    overlayEl.querySelector('#kk-m2-angle').addEventListener('input', e => { state.pillAngle = Number(e.target.value); renderPreview(); });
    overlayEl.querySelector('#kk-m3-head').addEventListener('input', e => { state.splitHeadline = e.target.value; renderPreview(); });
    overlayEl.querySelector('#kk-m3-curve').addEventListener('input', e => { state.splitCurve = Number(e.target.value); renderPreview(); });
    overlayEl.querySelector('#kk-m3-color').addEventListener('input', e => { state.splitMaskColor = e.target.value; renderPreview(); });

    overlayEl.querySelector('#kk-play-wipe').addEventListener('click', playWipe);
    overlayEl.querySelector('#kk-dl-shape').addEventListener('click', downloadSelectedShapeSvg);
    overlayEl.querySelector('#kk-dl-png').addEventListener('click', downloadSlidePng);
    overlayEl.querySelector('#kk-copy-svg').addEventListener('click', copyActiveSvg);
    overlayEl.querySelector('#kk-insert-new-slide').addEventListener('click', () => insertAsNewSlide(false));
    overlayEl.querySelector('#kk-insert-full').addEventListener('click', () => insertIntoActiveSlide(true));
    overlayEl.querySelector('#kk-insert-slide').addEventListener('click', () => insertIntoActiveSlide(false));

    renderGrid();
    renderPreview();
  }

  function openModal(initialMode) {
    buildModal();
    if (initialMode) setMode(initialMode);
    overlayEl.classList.add('open');
  }

  function closeModal() {
    stopWipe();
    state.wipeProgress = 1;
    if (overlayEl) overlayEl.classList.remove('open');
  }

  // =========================================================================
  // 7. AUTO-DOCK INTO KAAKITHAM'S "INSERT" RIBBON & "SHAPES & MERGE" PANEL
  // =========================================================================
  function createRibbonButton(label, mode) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kk-ribbon-mask-btn';
    btn.setAttribute('data-kk-mask-trigger', String(mode || 1));
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><circle cx="12" cy="12" r="3"/></svg><span>${label}</span>`;
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      openModal(mode || 1);
    });
    return btn;
  }

  function dockIntoKaakithamUI() {
    try {
      document.querySelectorAll('[data-kk-mask-trigger="2"]').forEach(el => el.remove());

      const mergeBtn = Array.from(document.querySelectorAll('button, [role="button"]'))
        .find(el => el.textContent && el.textContent.trim() === 'Merge Shapes');
      if (mergeBtn && mergeBtn.parentElement && !mergeBtn.parentElement.querySelector('[data-kk-mask-trigger="1"]')) {
        mergeBtn.insertAdjacentElement('afterend', createRibbonButton('Brush Masks (96)', 1));
      }

      const sideHeading = Array.from(document.querySelectorAll('h1,h2,h3,h4,div,span'))
        .find(el => el.childElementCount === 0 && el.textContent && el.textContent.trim().toUpperCase() === 'SHAPES & MERGE');
      if (sideHeading && sideHeading.parentElement && !sideHeading.parentElement.querySelector('.kk-side-mask-card')) {
        const card = document.createElement('div');
        card.className = 'kk-side-mask-card';
        card.innerHTML = `
          <div style="font-size:11px;font-weight:700;color:#312e81;">Brush Shapes & 3 Mask Templates</div>
          <button type="button">Open 96 Shapes & Masks</button>
        `;
        card.querySelector('button').addEventListener('click', () => openModal(1));
        sideHeading.insertAdjacentElement('afterend', card);
      }
    } catch (err) {
      console.warn('[KaakithamShapeMasks] Dock error:', err);
    }
  }

  // =========================================================================
  // 8. PPTX VIEWER LAYOUT GUARD (KEEPS HEADER, EXIT, EDIT & FULL SLIDE)
  // =========================================================================
  let viewerTimer = null;
  let dockTimer = null;
  let viewerBusy = false;
  let lastViewerKey = '';

  function saveOrigStyle(el) {
    if (!el || el.hasAttribute('data-kk-orig-style')) return;
    el.setAttribute('data-kk-orig-style', el.getAttribute('style') || '');
    el.setAttribute('data-kk-fixed', '1');
  }

  function restoreViewerStyles() {
    const shield = document.getElementById('kk-viewer-bot-bg');
    if (shield) shield.remove();
    document.querySelectorAll('[data-kk-orig-style]').forEach(el => {
      const orig = el.getAttribute('data-kk-orig-style');
      if (orig) el.setAttribute('style', orig);
      else el.removeAttribute('style');
      el.removeAttribute('data-kk-orig-style');
      el.removeAttribute('data-kk-fixed');
      el.removeAttribute('data-kk-scaled');
      el.removeAttribute('data-kk-objfit');
    });
    if (lastViewerKey && window.scrollY > 0) {
      window.scrollTo(0, 0);
    }
    lastViewerKey = '';
  }

  function resetScrollChain(el) {
    if (window.scrollY > 0 || window.scrollX > 0) window.scrollTo(0, 0);
    if (document.documentElement) {
      document.documentElement.scrollTop = 0;
      document.documentElement.scrollLeft = 0;
    }
    if (document.body) {
      document.body.scrollTop = 0;
      document.body.scrollLeft = 0;
    }
    let p = el;
    while (p && p !== document.body && p !== document.documentElement) {
      if (p.scrollTop > 0) p.scrollTop = 0;
      if (p.scrollLeft > 0) p.scrollLeft = 0;
      p = p.parentElement;
    }
  }

  function isElementVisible(el) {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function isDarkTheme() {
    if (document.documentElement.classList.contains('dark') || document.body.classList.contains('dark')) return true;
    const m = (getComputedStyle(document.body).backgroundColor || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!m) return false;
    return (Number(m[1]) * 299 + Number(m[2]) * 587 + Number(m[3]) * 114) / 1000 < 128;
  }

  function isHomeScreenVisible() {
    return Array.from(document.querySelectorAll('h1, h2')).some(h =>
      /Kaakitham Studio/i.test(h.textContent || '') && isElementVisible(h)
    );
  }

  function findPptxViewerBar() {
    const candidates = Array.from(document.querySelectorAll('div, section, header, nav')).filter(el => {
      if (overlayEl && overlayEl.contains(el)) return false;
      const t = el.textContent || '';
      if (!/Save\s*\.pptx/i.test(t) || !/\bExit\b/i.test(t) || !isElementVisible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.height > 18 && r.height < 96 && r.width > 280;
    });
    candidates.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    return candidates[0] || null;
  }

  function isPptxViewerActive() {
    return Boolean(findPptxViewerBar());
  }

  function findMainHeader() {
    const hdr = document.querySelector('header');
    if (hdr && /Export PDF|Templates|STUDIO/i.test(hdr.textContent || '')) return hdr;
    const matches = Array.from(document.querySelectorAll('div, nav')).filter(el => {
      const t = el.textContent || '';
      if (t.indexOf('Export PDF') < 0 || t.indexOf('Edit') < 0) return false;
      const r = el.getBoundingClientRect();
      return r.height > 28 && r.height < 110;
    });
    matches.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    return matches[0] || null;
  }

  function findBottomBar() {
    const el = Array.from(document.querySelectorAll('div, footer, nav')).filter(x => {
      const t = x.textContent || '';
      if (t.indexOf('PPT Workspace') < 0 || t.indexOf('Word Workspace') < 0 || !isElementVisible(x)) return false;
      const r = x.getBoundingClientRect();
      return r.height > 18 && r.height < 80 && r.bottom >= window.innerHeight - 24;
    }).sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0];
    if (!el) return null;
    let p = el;
    while (p.parentElement && p.parentElement !== document.body) {
      if (getComputedStyle(p).position === 'fixed') return p;
      if (p.parentElement.getBoundingClientRect().height > 80) break;
      p = p.parentElement;
    }
    return p;
  }

  function fixPptxViewerLayout() {
    if (viewerBusy) return;
    if (document.getElementById('kkt-ppt-root')) {
      restoreViewerStyles();
      return;
    }
    viewerBusy = true;
    try {
      const vb = findPptxViewerBar();
      if (!vb || isHomeScreenVisible()) {
        restoreViewerStyles();
        return;
      }

      if (!lastViewerKey) {
        resetScrollChain(vb);
      }

      const isDark = isDarkTheme();
      const barBg = isDark ? '#0f172a' : '#f8fafc';

      const hdr = findMainHeader();
      let hh = 0;
      if (hdr) {
        saveOrigStyle(hdr);
        if (getComputedStyle(hdr).display === 'none') {
          hdr.style.setProperty('display', 'flex', 'important');
        }
        hdr.style.setProperty('visibility', 'visible', 'important');
        hdr.style.setProperty('opacity', '1', 'important');
        hdr.style.setProperty('transform', 'none', 'important');
        hdr.style.setProperty('position', 'fixed', 'important');
        hdr.style.setProperty('top', '0', 'important');
        hdr.style.setProperty('left', '0', 'important');
        hdr.style.setProperty('right', '0', 'important');
        hdr.style.setProperty('width', '100%', 'important');
        hdr.style.setProperty('box-sizing', 'border-box', 'important');
        hdr.style.setProperty('z-index', '99990', 'important');
        hh = Math.ceil(hdr.getBoundingClientRect().height) || 56;
        if (hdr.getBoundingClientRect().top < -2 || vb.getBoundingClientRect().top < -2) {
          resetScrollChain(vb);
        }
      }

      const bot = findBottomBar();
      let bh = bot ? Math.max(0, Math.ceil(window.innerHeight - bot.getBoundingClientRect().top)) : 0;
      if (bh > 80) bh = 40;
      if (bot) {
        saveOrigStyle(bot);
        bot.style.setProperty('z-index', '99990', 'important');
        if (getComputedStyle(bot).backgroundColor === 'rgba(0, 0, 0, 0)') {
          bot.style.setProperty('background', barBg, 'important');
        }
      }
      if (bh > 0) {
        let shield = document.getElementById('kk-viewer-bot-bg');
        if (!shield) {
          shield = document.createElement('div');
          shield.id = 'kk-viewer-bot-bg';
          shield.setAttribute('data-kk-fixed', '1');
          document.body.appendChild(shield);
        }
        shield.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${bh}px;background:${barBg};z-index:99985;pointer-events:none;`;
      } else {
        const oldShield = document.getElementById('kk-viewer-bot-bg');
        if (oldShield) oldShield.remove();
      }

      let root = vb.parentElement || vb;
      while (root.parentElement && root.parentElement !== document.body) {
        if ((hdr && root.parentElement.contains(hdr)) || (bot && root.parentElement.contains(bot))) break;
        const cs = getComputedStyle(root);
        if (cs.position === 'fixed' || cs.position === 'absolute') break;
        root = root.parentElement;
      }
      const sharedShell = !root || root === document.body || root === vb || (hdr && root.contains(hdr)) || (bot && root.contains(bot));

      if (!sharedShell) {
        saveOrigStyle(root);
        root.style.setProperty('position', 'fixed', 'important');
        root.style.setProperty('top', hh + 'px', 'important');
        root.style.setProperty('bottom', bh + 'px', 'important');
        root.style.setProperty('left', '0', 'important');
        root.style.setProperty('right', '0', 'important');
        root.style.setProperty('width', 'auto', 'important');
        root.style.setProperty('max-width', 'none', 'important');
        root.style.setProperty('height', 'auto', 'important');
        root.style.setProperty('max-height', 'none', 'important');
        root.style.setProperty('transform', 'none', 'important');
        root.style.setProperty('margin', '0', 'important');
        root.style.setProperty('background', isDark ? '#0f172a' : '#eef2f6', 'important');
        root.style.setProperty('z-index', '99980', 'important');
        root.style.setProperty('box-sizing', 'border-box', 'important');
        root.style.setProperty('overflow', 'hidden', 'important');
      } else {
        saveOrigStyle(document.body);
        document.body.style.setProperty('padding-top', hh + 'px', 'important');
        document.body.style.setProperty('padding-bottom', bh + 'px', 'important');
      }

      saveOrigStyle(vb);
      vb.style.setProperty('position', sharedShell ? 'sticky' : 'relative', 'important');
      if (sharedShell) vb.style.setProperty('top', hh + 'px', 'important');
      vb.style.setProperty('margin-top', '0', 'important');
      vb.style.setProperty('flex-shrink', '0', 'important');
      vb.style.setProperty('visibility', 'visible', 'important');
      vb.style.setProperty('opacity', '1', 'important');
      vb.style.setProperty('transform', 'none', 'important');
      vb.style.setProperty('z-index', sharedShell ? '99982' : '5', 'important');

      if (!sharedShell && getComputedStyle(root).display !== 'grid' && vb.parentElement === root && vb.nextElementSibling) {
        const bodyRow = vb.nextElementSibling;
        if (bodyRow.getBoundingClientRect().height > 150 && bodyRow.querySelector('img, canvas, svg')) {
          root.style.setProperty('display', 'flex', 'important');
          root.style.setProperty('flex-direction', 'column', 'important');
          saveOrigStyle(bodyRow);
          bodyRow.style.setProperty('flex', '1 1 0%', 'important');
          bodyRow.style.setProperty('min-height', '0', 'important');
          bodyRow.style.setProperty('overflow', 'hidden', 'important');
          bodyRow.style.removeProperty('transform');
        }
      }

      const scope = sharedShell ? document.body : root;
      const paneCandidates = Array.from(scope.querySelectorAll('div, section, main')).filter(el => {
        if (el === scope || el === vb || vb.contains(el) || el.contains(vb)) return false;
        if (overlayEl && overlayEl.contains(el)) return false;
        if (hdr && (el === hdr || hdr.contains(el) || el.contains(hdr))) return false;
        if (bot && (el === bot || bot.contains(el) || el.contains(bot))) return false;
        const r = el.getBoundingClientRect();
        return r.left >= 70 && r.width > window.innerWidth * 0.45 && r.height > 200 && el.querySelector('img, canvas, svg');
      });
      paneCandidates.sort((a, b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const aScroll = /auto|scroll/.test(getComputedStyle(a).overflowY) ? 1 : 0;
        const bScroll = /auto|scroll/.test(getComputedStyle(b).overflowY) ? 1 : 0;
        if (aScroll !== bScroll) return bScroll - aScroll;
        return (ra.width * ra.height) - (rb.width * rb.height);
      });
      const pane = paneCandidates[0];
      if (!pane) return;

      if (!lastViewerKey) {
        const sideThumb = Array.from(scope.querySelectorAll('div, aside, section')).find(el => {
          if (el === scope || el === vb || el === pane || el.contains(pane)) return false;
          const r = el.getBoundingClientRect();
          return r.left < 40 && r.width >= 60 && r.width <= 260 && r.height > 200 && /Slide\s+1\b/i.test(el.textContent || '');
        });
        if (sideThumb && sideThumb.scrollTop > 0) sideThumb.scrollTop = 0;
      }

      const vbButtons = Array.from(vb.querySelectorAll('button'));
      const fitBtn = vbButtons.find(b => /^Fit$/i.test((b.textContent || '').trim()));
      const otherZoomActive = vbButtons.some(b =>
        /^(Width|100%)$/i.test((b.textContent || '').trim()) &&
        (/active|selected|primary/i.test(b.className) || b.getAttribute('aria-pressed') === 'true')
      );
      const isFit = !otherZoomActive && (
        !fitBtn ||
        /active|selected|primary/i.test(fitBtn.className) ||
        fitBtn.getAttribute('aria-pressed') === 'true' ||
        (!isDark && !/rgb\(255,\s*255,\s*255\)|rgba\(0,\s*0,\s*0,\s*0\)/.test(getComputedStyle(fitBtn).backgroundColor))
      );

      const slideLabel = (vb.textContent.match(/Slide\s+\d+\s*\/\s*\d+/i) || [''])[0];
      const key = `${hh}x${bh}x${window.innerWidth}x${window.innerHeight}x${isFit ? 1 : 0}x${slideLabel}`;

      saveOrigStyle(pane);
      pane.style.removeProperty('transform');
      pane.style.removeProperty('transform-origin');
      if (pane.parentElement && getComputedStyle(pane.parentElement).display.indexOf('flex') >= 0) {
        pane.style.setProperty('flex', '1 1 0%', 'important');
        pane.style.setProperty('min-width', '0', 'important');
        pane.style.setProperty('min-height', '0', 'important');
      }
      pane.style.setProperty('box-sizing', 'border-box', 'important');
      pane.style.setProperty('padding', '12px', 'important');
      pane.style.setProperty('display', 'flex', 'important');
      pane.style.setProperty('flex-direction', 'column', 'important');
      pane.style.setProperty('align-items', isFit ? 'center' : 'flex-start', 'important');
      pane.style.setProperty('justify-content', 'flex-start', 'important');
      pane.style.setProperty('overflow-x', isFit ? 'hidden' : 'auto', 'important');
      pane.style.setProperty('overflow-y', 'auto', 'important');

      let slideCard = pane.children.length === 1 ? pane.firstElementChild : Array.from(pane.children)
        .filter(c => c.getBoundingClientRect().width >= 300 && c.getBoundingClientRect().height >= 160 && c.querySelector('img, canvas, svg'))
        .sort((a, b) => (b.getBoundingClientRect().width * b.getBoundingClientRect().height) - (a.getBoundingClientRect().width * a.getBoundingClientRect().height))[0];

      while (slideCard && slideCard.tagName.toLowerCase() === 'div' && slideCard.children.length === 1 && slideCard.firstElementChild.offsetWidth >= 300) {
        slideCard = slideCard.firstElementChild;
      }
      if (!slideCard) return;

      if (key === lastViewerKey && slideCard.hasAttribute('data-kk-scaled')) return;

      if (key !== lastViewerKey && slideCard.hasAttribute('data-kk-scaled')) {
        const orig = slideCard.getAttribute('data-kk-orig-style');
        if (orig !== null) {
          if (orig) slideCard.setAttribute('style', orig);
          else slideCard.removeAttribute('style');
        }
        slideCard.removeAttribute('data-kk-scaled');
      }

      if (!isFit) {
        if (slideCard.hasAttribute('data-kk-scaled')) {
          const orig = slideCard.getAttribute('data-kk-orig-style') || '';
          if (orig) slideCard.setAttribute('style', orig);
          else slideCard.removeAttribute('style');
          slideCard.removeAttribute('data-kk-scaled');
        }
        pane.querySelectorAll('img[data-kk-objfit]').forEach(im => {
          const orig = im.getAttribute('data-kk-orig-style') || '';
          if (orig) im.setAttribute('style', orig);
          else im.removeAttribute('style');
          im.removeAttribute('data-kk-objfit');
        });
        lastViewerKey = key;
        return;
      }

      pane.querySelectorAll('img').forEach(im => {
        if (!im.complete) {
          im.addEventListener('load', scheduleViewerFix, { once: true });
          return;
        }
        if ((im.naturalWidth >= 400 || im.offsetWidth >= 280) && getComputedStyle(im).objectFit === 'cover') {
          saveOrigStyle(im);
          im.style.setProperty('object-fit', 'contain', 'important');
          im.setAttribute('data-kk-objfit', '1');
        }
      });

      const aW = Math.max(200, pane.clientWidth - 24);
      const aH = Math.max(160, pane.clientHeight - 24);
      const tag = slideCard.tagName.toLowerCase();

      if (tag === 'img' || tag === 'canvas' || tag === 'svg') {
        if (tag === 'img' && !slideCard.complete) {
          slideCard.addEventListener('load', scheduleViewerFix, { once: true });
          return;
        }
        saveOrigStyle(slideCard);
        slideCard.style.setProperty('max-width', aW + 'px', 'important');
        slideCard.style.setProperty('max-height', aH + 'px', 'important');
        slideCard.style.setProperty('width', 'auto', 'important');
        slideCard.style.setProperty('height', 'auto', 'important');
        slideCard.style.setProperty('display', 'block', 'important');
        slideCard.style.setProperty('margin', '0 auto', 'important');
        slideCard.setAttribute('data-kk-scaled', '1');
      } else {
        const natW = Math.max(slideCard.offsetWidth, slideCard.scrollWidth);
        const natH = Math.max(slideCard.offsetHeight, slideCard.scrollHeight);
        if (natW >= 300 && natH >= 160 && (natW > aW + 2 || natH > aH + 2 || slideCard.scrollWidth > slideCard.offsetWidth + 6 || slideCard.scrollHeight > slideCard.offsetHeight + 6)) {
          saveOrigStyle(slideCard);
          const sc = Math.min(1, aW / natW, aH / natH);
          slideCard.style.setProperty('width', natW + 'px', 'important');
          slideCard.style.setProperty('height', natH + 'px', 'important');
          slideCard.style.setProperty('max-width', 'none', 'important');
          slideCard.style.setProperty('max-height', 'none', 'important');
          slideCard.style.setProperty('flex-shrink', '0', 'important');
          slideCard.style.setProperty('transform-origin', 'top center', 'important');
          slideCard.style.setProperty('transform', `scale(${sc.toFixed(4)})`, 'important');
          slideCard.style.setProperty('margin', `0 auto -${Math.max(0, Math.round(natH * (1 - sc)))}px auto`, 'important');
          slideCard.setAttribute('data-kk-scaled', '1');
        }
      }

      if (key !== lastViewerKey) {
        pane.scrollTop = 0;
        pane.scrollLeft = 0;
        lastViewerKey = key;
      }
    } catch (err) {
      console.warn('[KaakithamShapeMasks] Viewer layout guard error:', err);
    } finally {
      setTimeout(() => { viewerBusy = false; }, 140);
    }
  }

  function scheduleViewerFix() {
    if (viewerTimer) clearTimeout(viewerTimer);
    viewerTimer = setTimeout(fixPptxViewerLayout, 140);
  }

  function scheduleDock() {
    if (dockTimer) clearTimeout(dockTimer);
    dockTimer = setTimeout(dockIntoKaakithamUI, 150);
  }

  function init() {
    injectStyles();
    dockIntoKaakithamUI();
    scheduleViewerFix();

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlayEl && overlayEl.classList.contains('open')) {
        closeModal();
      }
    });

    document.addEventListener('click', e => {
      if (overlayEl && overlayEl.contains(e.target)) return;
      const targetEl = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
      if (targetEl && !targetEl.closest('.kk-inserted-mask')) {
        document.querySelectorAll('.kk-inserted-mask.kk-selected').forEach(el => el.classList.remove('kk-selected'));
      }
      const clickBtn = targetEl && targetEl.closest ? targetEl.closest('button, a, [role="button"]') : null;
      const txt = ((clickBtn || targetEl) && (clickBtn || targetEl).textContent || '').trim();
      const label = (clickBtn && ((clickBtn.getAttribute('title') || '') + ' ' + (clickBtn.getAttribute('aria-label') || ''))) || '';
      if (/^(Fit|Single|All|Width|100%|Zen|Slide\s+\d+|Edit|Exit|Home|PPT Workspace|Word Workspace)$/i.test(txt) || /\b(home|exit|close|edit)\b/i.test(label)) {
        lastViewerKey = '';
        scheduleViewerFix();
        setTimeout(fixPptxViewerLayout, 240);
      }
      const m = txt.match(/^Slide\s+(\d+)\b/i);
      if (m) {
        lastSelectedSlideIndex = parseInt(m[1], 10) - 1;
        return;
      }
      const slides = findAllSlideContainers();
      const hitIdx = slides.findIndex(s => s === e.target || s.contains(e.target));
      if (hitIdx >= 0) {
        lastSelectedSlideIndex = hitIdx;
        lastClickedSlideEl = slides[hitIdx];
      }
    }, true);

    const obs = new MutationObserver(mutations => {
      const onlyOurs = mutations.every(m => {
        const node = m.target && m.target.nodeType === 1 ? m.target : (m.target && m.target.parentElement);
        if (node && node.closest && (
          node.closest('.kk-inserted-mask') ||
          node.closest('.kk-studio-overlay') ||
          node.closest('.kk-mask-toast') ||
          node.id === 'kk-viewer-bot-bg' ||
          node.hasAttribute('data-kk-fixed')
        )) return true;
        if (m.type === 'childList') {
          const changed = Array.from(m.addedNodes).concat(Array.from(m.removedNodes));
          if (changed.length > 0 && changed.every(n => n.nodeType === 1 && n.id === 'kk-viewer-bot-bg')) return true;
        }
        return false;
      });
      if (onlyOurs) return;
      scheduleDock();
      scheduleSyncSlides();
      scheduleViewerFix();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', () => {
      lastViewerKey = '';
      scheduleViewerFix();
    });
    console.info('[KaakithamShapeMasks] Loaded cleanly (' + SHAPE_LIBRARY.length + ' shapes).');
  }

  global.KaakithamShapeMasks = {
    shapes: SHAPE_LIBRARY,
    open: openModal,
    close: closeModal,
    dock: dockIntoKaakithamUI,
    fitViewer: fixPptxViewerLayout
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);