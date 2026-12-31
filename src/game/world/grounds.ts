/** What the ground of each newer course is made of: every colour the turf is drawn with, in linear light. `Terrain.ts` works them in; a course has one of these or one of the three older kinds. */
export interface Ground {
  /** How much of the folding in a steep face of sand is smoothed out of its shading, with a shadow under the lip instead. */ still?: number;
  /** Dark and light of the long grass. */ rough: string; /** Anything that grows through it, worked on `rough`; n1, n2, s, p, detail, dist and way are to hand. */ through?: string;
  /** The first cut, dark and light. */ cut: string; /** The floor beyond the holes, a whole colour. */ wild: string;
  /** Mown stripes, dark and light, and what is done to them. */ fair: string; onFair?: string; green: string; collar: string; tee: string; sand: string; /** The surface of the path. */ slab: string; /** Wet ground by fresh water. */ bank: string;
  /** The country from afar, dark and light. */ leaf: string;
}
export type OwnKind = 'auld' | 'lagoon' | 'sands' | 'steel';
export const GROUNDS: Record<OwnKind, Ground> = {
  // Old links turf on sand: fine and tight, bleached by the wind, with dry gold wherever it is not cut. Greens hardly greener than the fairways they run out of.
  auld: {
    rough: 'vec3(.112,.122,.040), vec3(.205,.192,.070)',
    through: `{ float hay = smoothstep(.28, .56, n2.g * .5 + n1.r * .5); rough = mix(rough, vec3(.430,.335,.150) * (.62 + n1.g * .76) * mix(vec3(1.), detail, .85), hay * .82 * smoothstep(.8, 3.4, s.b)); float purple = smoothstep(.60, .74, texture2D(uNoise, p * .017 + .6).g) * smoothstep(3., 6., s.b); rough = mix(rough, vec3(.125,.070,.078) * (.6 + n1.g * .8), purple * .5); }`,
    cut: 'vec3(.108,.138,.042), vec3(.158,.180,.058)', wild: 'mix(vec3(.155,.142,.056), vec3(.410,.322,.146), smoothstep(.33, .68, n2.r * .6 + n1.g * .4))',
    fair: 'vec3(.108,.158,.044), vec3(.138,.190,.054)', onFair: 'fair = mix(fair, vec3(.268,.228,.102) * (.8 + n1.g * .4) * detail, smoothstep(.42, .76, n2.g * .55 + n1.b * .45) * .42);',
    green: 'vec3(.130,.206,.056), vec3(.146,.226,.063)', collar: 'vec3(.116,.170,.048)', tee: 'vec3(.112,.162,.046), vec3(.138,.188,.055)', sand: 'vec3(.74,.665,.52)', slab: 'vec3(.385,.355,.300)', bank: 'vec3(.12,.115,.060)',
    leaf: 'vec3(.185,.165,.068), vec3(.440,.350,.165)',
  },
  // Bermuda grass in the heat: thick, bright and close, on pale shell sand; pine straw and leaf litter under the trees.
  lagoon: {
    rough: 'vec3(.074,.132,.030), vec3(.128,.196,.046)',
    through: `{ float worn = smoothstep(.62, .82, n2.g * .55 + n1.r * .45); rough = mix(rough, vec3(.205,.205,.082) * (.72 + n1.g * .5) * mix(vec3(1.), detail, .7), worn * .55 * smoothstep(1., 5., s.b)); }`,
    cut: 'vec3(.080,.148,.032), vec3(.112,.186,.043)', wild: 'mix(vec3(.190,.120,.062), vec3(.105,.122,.040), smoothstep(.36, .62, n2.r * .6 + n1.g * .4))',
    fair: 'vec3(.096,.184,.036), vec3(.136,.232,.050)', green: 'vec3(.120,.236,.050), vec3(.140,.262,.058)', collar: 'vec3(.098,.186,.040)', tee: 'vec3(.102,.192,.038), vec3(.128,.220,.047)', sand: 'vec3(.80,.765,.66)', slab: 'vec3(.475,.440,.370)', bank: 'vec3(.085,.092,.040)',
    leaf: 'vec3(.060,.098,.030), vec3(.135,.180,.058)',
  },
  // Sandhills: no long grass at all. Beside the fairways lies pale sand trodden hard, strewn with needles and spotted with wiregrass; under the pines a floor of russet straw. The fairways are browned at their edges.
  sands: {
    rough: 'vec3(.500,.400,.255), vec3(.640,.540,.370)',
    through: `{ rough = mix(rough, rough / mix(vec3(1.), detail, .9) * mix(vec3(1.), vec3(dot(detail, vec3(.333))), .5), .9); float needles = smoothstep(.40, .66, n1.g * .6 + n2.r * .5); rough = mix(rough, vec3(.300,.158,.074) * (.7 + n1.r * .6) * mix(vec3(1.), detail, .6), needles * .55); float weed = smoothstep(.48, .74, n2.g * .42 + n1.b * .58); rough = mix(rough, vec3(.300,.262,.130) * (.7 + n1.g * .6) * mix(vec3(1.), detail, .7), weed * .5); }`,
    cut: 'vec3(.215,.215,.088), vec3(.300,.268,.120)', wild: 'mix(vec3(.235,.105,.046), vec3(.400,.205,.092), smoothstep(.3, .7, n1.g * .5 + texture2D(uNoise, p * .31).b * .5)) * mix(vec3(1.), vec3(dot(detail, vec3(.333))), .5)',
    fair: 'vec3(.128,.186,.052), vec3(.150,.210,.060)', onFair: 'fair = mix(fair, vec3(.255,.232,.100) * (.8 + n1.g * .4) * detail, max(smoothstep(-3.4, .4, s.b + (n1.r - .5) * 3.) * .75, smoothstep(.46, .78, n2.g * .55 + n1.b * .45) * .3));',
    green: 'vec3(.132,.226,.062), vec3(.150,.248,.070)', collar: 'vec3(.128,.186,.052)', tee: 'vec3(.134,.192,.054), vec3(.152,.212,.062)', sand: 'vec3(.84,.745,.585)', slab: 'vec3(.455,.375,.275)', bank: 'vec3(.120,.100,.048)',
    leaf: 'vec3(.085,.100,.036), vec3(.235,.185,.080)',
  },
  // Hill turf at the end of summer: rough cut thick, dark and lush, running up into fescue left to stand and gone to straw. Greens shaved so close that they shine.
  steel: {
    still: 0.62,
    rough: 'vec3(.052,.098,.026), vec3(.092,.150,.038)',
    through: `{ float deep = smoothstep(1.6, 2.3, s.b), shag = texture2D(uNoise, p * .043).r * .5 + texture2D(uNoise, p.yx * .11 + .13).b * .5; rough *= mix(1., mix(.66, 1.22, smoothstep(.32, .68, shag)), deep * (1. - .7 * smoothstep(35., 160., dist))) * mix(vec3(1.), vec3(.86, .95, .84), deep); float mop = texture2D(uNoise, p * .31).b * .5 + texture2D(uNoise, p.yx * .83 + .4).r * .5; rough *= 1. + (smoothstep(.3, .7, mop) - .5) * .5 * deep * smoothstep(7., 15., dist) * (1. - smoothstep(60., 140., dist)); } { float hay = smoothstep(.36, .62, n2.g * .55 + n1.r * .45) * smoothstep(2.8, 3.9, s.b); rough = mix(rough, vec3(.400,.310,.145) * (.62 + n1.g * .76) * mix(vec3(1.), detail, .85), hay * .3); float worn = smoothstep(.66, .84, n2.r * .5 + n1.b * .5); rough = mix(rough, vec3(.150,.165,.062) * (.72 + n1.g * .5) * mix(vec3(1.), detail, .7), worn * .5 * (1. - smoothstep(1.4, 2.2, s.b) * .8)); }`,
    cut: 'vec3(.064,.120,.030), vec3(.090,.152,.038)', wild: 'mix(vec3(.135,.140,.052), vec3(.400,.315,.155), smoothstep(.36, .68, n2.r * .55 + n1.g * .45)) * mix(vec3(1.), detail, .95)',
    fair: 'vec3(.086,.168,.040), vec3(.124,.214,.054)', green: 'vec3(.128,.232,.066), vec3(.146,.256,.075)', collar: 'vec3(.090,.172,.044)', tee: 'vec3(.092,.174,.044), vec3(.116,.202,.052)', sand: 'vec3(.71,.635,.51)', slab: 'vec3(.350,.345,.335)', bank: 'vec3(.080,.088,.042)',
    leaf: 'vec3(.062,.090,.030), vec3(.200,.205,.082)',
  },
};
