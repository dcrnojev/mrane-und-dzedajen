import { factions, type Faction } from "./sector";

interface Commander {
  colors: string;
  sprite: string;
}

// 0–5 uniform, 6–9 crest, a–d face, e–g trim. The eyes and voice use a second palette for their animated frames.
const commanders: Record<Faction, Commander> = {
  terran: {
    colors: "090f23 161e40 253c6b 3f6bab 78cfe2 ecffff 36436b 6578a0 accbe3 f3fcff 572d44 995258 d68464 ffc994 be6e2b f7ba49 fff7ac",
    sprite: `
....................000000
................0000999999000
.............00099988889999990
...........00999888899999988990
..........098888899999888887780
.........098888999988888777770
........099889988888777766670
........0988888888777666abc670
.......09888788877660abcdcccb0
.......098877887760abccddddcb0
.......08777887660abcccdddddc0
.......0876887660aabbccdddddc0
......0876877600ab0000cccdd00
......08666760babcdbb000bb0b0
......07660000abccb0000bcd000
......070244420abc0wipbcdcwip0
......070435430abcccccccdcccb0
.......602ff520abbcccccbdcccb0
.......6023f420abbcccccacdc0
........013320aabbcccccbaabc0
........00110aaabbccccccccc0
..........00baaaabbcc00000b0
........0010abaaabbccmmmbb0
........0230abbaaabbbcccb0
.......04210abbbbaaaabbb0
.......043210abbbbbbaa00000
.......0143210aaaaaa0033440
.....0011644210aaa003342110
...00432101342100023421120000
..0454322100342001421102034420
.045433332101f200f21101220333200
0443222211102fg0gf11012fff0233220
23322211111022f0f11012233302222220
3222122332110220010222gfgf012111110
222123332211102001222122221111111110
221233222111110011112111111111111111`,
  },
  scrap: {
    colors: "1c101d 342237 54304a 875462 d79c84 fcebc4 7e2c29 c3481b ff8325 ffd054 743746 b35b46 e9955c ffc17a aa500f f99513 ffe583",
    sprite: `
..............00000....0
.........0000099999000090
........00998888888899880
........09888888888888770
.......0988777777788877600
.......0877700000677776000
......007000dddddc000060440
.....0430cddddddccbbb006420
.....0320cccccbccbbbbba0040
.....0420cdddccbbbbaaaaa0230
.....030bcccccccccbaaaaa0130
.....030c00bbccbbb0000aa0010
.....00ba6200bb00023332046000
.....0b00000ab023300032204550
.....0c0piw0cb0330ggf011034420
....0bcbbbbccb030gggf031023320
....0cccbbbccb0110gf021103fe20
...0cddccccccb001000211022fe20
...0bbbcaaabbbba0011100222220
....000444444444ba0000a01110
....05444333334443322aa0030
....043300000033433322a0320
....03333mmmm32333322203220
..00032224443333332220332100000
.0980224433333432222032210899980
.087023433333332220023210988880
.0760233332333222000321098766000
.07600233233222002321098760098880
.076300222220003321109760098877770
00763010000033322100776009880000760
98073221033222211067660087705502070
88073221111111000666030877044032060
77066322111000066660308770300322100
660033221000666660330877003332211000
303032210666600033320870332211110033
303302210600033332220770222111100333`,
  },
  veyra: {
    colors: "160f38 271957 3d237a 6748bd a67aff eddfff 672aaa a844ef da8aff ffdeff 39235d 7854ad b992dc f4d4fa ba7241 ffca62 fffff0",
    sprite: `
.................00
................0890
...........0...088790...0
..........090..087680..090
.........088900876668009880
.....0...087708768867807780...0
.....90..087607689976707870..09
.....790087860768dd867068780097
.....88906776067688676067760988
.....87896766067677676066769878
.....877788600660ff066006887778
.....08776600ff0fggf0ff00667780
......07600ff00fggggf00ff00670
......000ff00db0fggf0bd00ff000
..90000ff00dccba0ff0abccd00ff00009
..8900f002bcdcbaa00aabcdcb200f0098
..08800222000cbaabbaabc00022200880
...076011a0wwi0abbba0iww0a110670
....07601ab0aaabdddbaaa0ba10670
.....06011bbaaacdddcaaabb11060
......00f01abbbcdddcbbba10f00
.......0f0b1abbccccbbba1b0f0
.......090bc1abmmmmba1cb090
.......080bbc10bccb01cbb080
.......0700abb10bb01bba0070
.......00e0aba000000aba0e00
......080f0aa01bbbb10aa0f080
.....0870g00031baab13000g0780
....08760044231aaaa13244006780
..008760445432100001234544067800
.098760431144f0fgggf0f441134067890
0987603211220f088880f0221123067890
087603211220f08877880f022112306780
07603211200f0877667780f00211230670
060221100ff008766667800ff001122060
0032100ff0022076666702200ff0012300`,
  },
  hollow: {
    colors: "09081a 201028 3e1335 771637 d12a44 ff6959 610e2d b91c3a f44142 ff9b76 5e1e3d 923448 e2816e ffb995 d22432 ff6548 fffec4",
    sprite: `
..0..............................0
..c0............................0c
..bc0........0..00..0..........0cb
..abc0......0d00dd00d0........0cba
...abc0....0cb0cdcc0bc0......0cba
...0abc00.0cb0dccbc0abc0...00cba0
....0abcc00ba0ccbba0aba000ccbaa0
....00abcbbba0cbba00aaabbcbbaa00
.....00aaabbb0bba000bbbaaa100
.00..01100aaab0aa00baaa00110..00
..c00.0113200a0a000a0023110.00c
..0bc0001344300000034431000cb0
...0abc001334400004433100cba0
....0aabc01234444443210cbaa0
.....00abc010iiiiii010cba00
..00...00ab0iiippiii0ba00...00
..0c000...0iiwwppiiii0...000c0
...0bbc0000iiiippiiii0000cbb0
....00aa3210iiiiii0123aa00
......01012344444444321010
......0a0c000333333000c0a0
.....0b0bcddc000000cddcb0b0
....0b0abccdmm00mm00dccba0b0
...0c0abc0cd00mmmm00dc0cba0c0
..0c00cb00bc0mmmmmm0cb00bc00c0
.0b0.0ba00bc00mmmm00cb00ab0.0b0
.00..0a0310b0cd00dc0b0130a0..00
.....00043210bcddcb01234000
...02004332110bccb01123340020
..0230043211100bb0011123400320
..0344012100231001320012104430
.012340010246610016642010043210
01233420046788000088764002433210
01233440467231000013276404433210
01122340462100133100126404322110
00112230410001233210001403221100`,
  },
};

const frames = new WeakMap<HTMLCanvasElement, string>();

export function portrait(canvas: HTMLCanvasElement, faction: Faction, time: number) {
  const blink = (time + 1.4) % 4.7 < 0.18;
  const speak = time % 4 < 2.7 && Math.sin(time * 17) + Math.cos(time * 3) > 0.55;
  const frame = faction + Number(blink) + Number(speak);
  if (frames.get(canvas) === frame) return;
  frames.set(canvas, frame);

  if (canvas.width !== 36 || canvas.height !== 36) canvas.width = canvas.height = 36;
  const g = canvas.getContext("2d")!;
  const color = factions[faction].color;
  const gradient = g.createLinearGradient(0, 0, 0, 36);
  gradient.addColorStop(0, "#0a1028");
  gradient.addColorStop(1, color);
  g.fillStyle = gradient;
  g.fillRect(0, 0, 36, 36);
  g.fillStyle = "#0a102855";
  for (let y = 0; y < 36; y += 2) g.fillRect(0, y, 36, 1);

  const { colors, sprite } = commanders[faction];
  const palette = colors.split(" ").map((hex) => "#" + hex);
  const ink: Record<string, string> = {
    w: blink ? palette[1]! : "#fffbd5",
    p: palette[0]!,
    i: blink ? palette[1]! : color,
    m: speak ? palette[0]! : palette[faction === "hollow" ? 3 : 11]!,
  };
  sprite
    .trim()
    .split("\n")
    .forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const key = row[x]!;
        if (key === ".") continue;
        g.fillStyle = ink[key] ?? palette[parseInt(key, 17)]!;
        g.fillRect(x, y, 1, 1);
      }
    });
  g.fillStyle = "#09102b33";
  g.fillRect(0, Math.floor(time * 23) % 36, 36, 1);
}
