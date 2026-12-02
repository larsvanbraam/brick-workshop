/**
 * LDraw colour IDs to BrickLink colour IDs, for a BrickLink wanted list.
 *
 * Matched by name against BrickLink's colour guide (https://www.bricklink.com/catalogColors.asp,
 * retrieved 2026-12-02), with Grey spelt Gray and Trans colours hyphenated, and a few speckle
 * names aliased by hand. LDraw 89 Blue Violet is left out: BrickLink's colour of that name is a
 * newer shade. Rubber, canvas, opal and Modulex colours have no entry; the wanted list flags them.
 */
export const BRICKLINK_COLORS: ReadonlyMap<number, number> = new Map([
  [0, 11], // Black → Black
  [1, 7], // Blue → Blue
  [2, 6], // Green → Green
  [3, 39], // Dark Turquoise → Dark Turquoise
  [4, 5], // Red → Red
  [5, 47], // Dark Pink → Dark Pink
  [6, 8], // Brown → Brown
  [7, 9], // Light Grey → Light Gray
  [8, 10], // Dark Grey → Dark Gray
  [9, 62], // Light Blue → Light Blue
  [10, 36], // Bright Green → Bright Green
  [11, 40], // Light Turquoise → Light Turquoise
  [12, 25], // Salmon → Salmon
  [13, 23], // Pink → Pink
  [14, 3], // Yellow → Yellow
  [15, 1], // White → White
  [17, 38], // Light Green → Light Green
  [18, 33], // Light Yellow → Light Yellow
  [19, 2], // Tan → Tan
  [20, 44], // Light Violet → Light Violet
  [21, 46], // Glow In Dark Opaque → Glow In Dark Opaque
  [22, 24], // Purple → Purple
  [25, 4], // Orange → Orange
  [26, 71], // Magenta → Magenta
  [27, 34], // Lime → Lime
  [28, 69], // Dark Tan → Dark Tan
  [29, 104], // Bright Pink → Bright Pink
  [30, 157], // Medium Lavender → Medium Lavender
  [31, 154], // Lavender → Lavender
  [33, 14], // Trans Dark Blue → Trans-Dark Blue
  [34, 20], // Trans Green → Trans-Green
  [35, 108], // Trans Bright Green → Trans-Bright Green
  [36, 17], // Trans Red → Trans-Red
  [37, 50], // Trans Dark Pink → Trans-Dark Pink
  [38, 18], // Trans Neon Orange → Trans-Neon Orange
  [40, 13], // Trans Brown → Trans-Brown
  [41, 74], // Trans Medium Blue → Trans-Medium Blue
  [42, 16], // Trans Neon Green → Trans-Neon Green
  [43, 15], // Trans Light Blue → Trans-Light Blue
  [45, 107], // Trans Pink → Trans-Pink
  [46, 19], // Trans Yellow → Trans-Yellow
  [47, 12], // Trans Clear → Trans-Clear
  [52, 51], // Trans Purple → Trans-Purple
  [54, 121], // Trans Neon Yellow → Trans-Neon Yellow
  [57, 98], // Trans Orange → Trans-Orange
  [60, 57], // Chrome Antique Brass → Chrome Antique Brass
  [61, 52], // Chrome Blue → Chrome Blue
  [62, 64], // Chrome Green → Chrome Green
  [63, 82], // Chrome Pink → Chrome Pink
  [64, 122], // Chrome Black → Chrome Black
  [68, 96], // Very Light Orange → Very Light Orange
  [70, 88], // Reddish Brown → Reddish Brown
  [71, 86], // Light Bluish Grey → Light Bluish Gray
  [72, 85], // Dark Bluish Grey → Dark Bluish Gray
  [73, 42], // Medium Blue → Medium Blue
  [74, 37], // Medium Green → Medium Green
  [75, 116], // Speckle Black Copper → Speckle Copper
  [78, 90], // Light Nougat → Light Nougat
  [79, 60], // Milky White → Milky White
  [80, 67], // Metallic Silver → Metallic Silver
  [81, 70], // Metallic Green → Metallic Green
  [82, 65], // Metallic Gold → Metallic Gold
  [83, 244], // Pearl Black → Pearl Black
  [84, 150], // Medium Nougat → Medium Nougat
  [86, 91], // Light Brown → Light Brown
  [92, 28], // Nougat → Nougat
  [100, 26], // Light Salmon → Light Salmon
  [110, 43], // Violet → Violet
  [112, 73], // Medium Violet → Medium Violet
  [114, 100], // Glitter Trans Dark Pink → Glitter Trans-Dark Pink
  [115, 76], // Medium Lime → Medium Lime
  [117, 101], // Glitter Trans Clear → Glitter Trans-Clear
  [118, 41], // Aqua → Aqua
  [120, 35], // Light Lime → Light Lime
  [121, 32], // Light Orange → Light Orange
  [123, 231], // Dark Salmon → Dark Salmon
  [128, 225], // Dark Nougat → Dark Nougat
  [129, 102], // Glitter Trans Purple → Glitter Trans-Purple
  [132, 111], // Speckle Black Silver → Speckle Silver
  [133, 151], // Speckle Black Gold → Speckle Gold
  [134, 84], // Copper → Copper
  [135, 66], // Pearl Light Grey → Pearl Light Gray
  [142, 61], // Pearl Light Gold → Pearl Light Gold
  [148, 77], // Pearl Dark Grey → Pearl Dark Gray
  [150, 119], // Pearl Very Light Grey → Pearl Very Light Gray
  [151, 99], // Very Light Bluish Grey → Very Light Bluish Gray
  [176, 252], // Pearl Red → Pearl Red
  [180, 161], // Dark Yellow → Dark Yellow
  [183, 83], // Pearl White → Pearl White
  [187, 255], // Pearl Brown → Pearl Brown
  [189, 235], // Reddish Gold → Reddish Gold
  [191, 110], // Bright Light Orange → Bright Light Orange
  [212, 105], // Bright Light Blue → Bright Light Blue
  [216, 27], // Rust → Rust
  [219, 245], // Lilac → Lilac
  [220, 246], // Light Lilac → Light Lilac
  [225, 172], // Warm Yellowish Orange → Warm Yellowish Orange
  [226, 103], // Bright Light Yellow → Bright Light Yellow
  [232, 87], // Sky Blue → Sky Blue
  [272, 63], // Dark Blue → Dark Blue
  [285, 221], // Trans Light Green → Trans-Light Green
  [288, 80], // Dark Green → Dark Green
  [294, 118], // Glow In Dark Trans → Glow In Dark Trans
  [297, 115], // Pearl Gold → Pearl Gold
  [300, 250], // Metallic Copper → Metallic Copper
  [302, 162], // Glitter Trans Light Blue → Glitter Trans-Light Blue
  [308, 120], // Dark Brown → Dark Brown
  [313, 72], // Maersk Blue → Maersk Blue
  [315, 95], // Flat Silver → Flat Silver
  [320, 59], // Dark Red → Dark Red
  [321, 153], // Dark Azure → Dark Azure
  [322, 156], // Medium Azure → Medium Azure
  [323, 152], // Light Aqua → Light Aqua
  [326, 158], // Yellowish Green → Yellowish Green
  [329, 159], // Glow In Dark White → Glow In Dark White
  [330, 155], // Olive Green → Olive Green
  [334, 21], // Chrome Gold → Chrome Gold
  [335, 58], // Sand Red → Sand Red
  [339, 163], // Glitter Trans Neon Green → Glitter Trans-Neon Green
  [341, 222], // Glitter Trans Orange → Glitter Trans-Orange
  [346, 249], // Reddish Copper → Reddish Copper
  [351, 94], // Medium Dark Pink → Medium Dark Pink
  [353, 220], // Coral → Coral
  [366, 29], // Earth Orange → Earth Orange
  [368, 236], // Neon Yellow → Neon Yellow
  [370, 240], // Medium Brown → Medium Brown
  [371, 241], // Medium Tan → Medium Tan
  [373, 54], // Sand Purple → Sand Purple
  [378, 48], // Sand Green → Sand Green
  [379, 55], // Sand Blue → Sand Blue
  [383, 22], // Chrome Silver → Chrome Silver
  [402, 167], // Reddish Orange → Reddish Orange
  [424, 173], // Ochre Yellow → Ochre Yellow
  [430, 175], // Warm Pink → Warm Pink
  [450, 106], // Fabuland Brown → Fabuland Brown
  [462, 31], // Medium Orange → Medium Orange
  [484, 68], // Dark Orange → Dark Orange
  [503, 49], // Very Light Grey → Very Light Gray
  [509, 160], // Fabuland Orange → Fabuland Orange
  [510, 248], // Fabuland Lime → Fabuland Lime
  [10015, 171], // Lemon → Lemon
  [10017, 56], // Rose Pink → Rose Pink
  [10375, 251], // Trans Black → Trans-Black
]);
