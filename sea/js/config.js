// All text, story beats and tunables live here.
export { VERSES } from './verses.js';

export const SURAH = { 26: 'الشعراء', 20: 'طه' };

export const TEXT = {
  title: 'انفلاق البحر',
  lead: 'امشِ مع بني إسرائيل عند الشروق، وقِف أمام البحر، ثم اعبر بين جبلين من ماء.',
  start: 'ابدأ الرحلة',
  about: 'الثابت والمتخيَّل',
  scenes: {
    journey: { goal: 'سِر مع القوم نحو البحر', from: 'الصحراء', to: 'الشاطئ' },
    flee: { goal: 'اركض مع القوم نحو البحر', from: 'الصحراء', to: 'الشاطئ' },
    rise: { goal: 'أكمل نحو البحر', from: 'الصحراء', to: 'الشاطئ' },
    sea: { goal: 'قِف مع القوم عند البحر', from: 'الصحراء', to: 'الشاطئ' },
    crossing: { goal: 'اعبر الطريق اليابس', from: 'الشاطئ', to: 'الضفة الأخرى' },
  },
  art: 'مشهد متخيَّل',
  artDrown: 'تصوير فني',
  grab: 'أمسك يده',
  end: {
    title: 'ونجا القوم أجمعون',
    body: 'حين أحاط الخوف بالقوم وبدا البحر نهاية الطريق، جعل الله لهم من البحر نفسه طريقًا. في القصة تذكير بأن التوكّل على الله ثقةٌ به مع الأخذ بالأسباب، وأن الفرج قد يأتي من حيث لا يُحتسب.',
    again: 'أعد الرحلة',
  },
  facts: {
    quran: ['خروج بني إسرائيل ليلًا، واتّباع فرعون وجنوده لهم', 'إدراك الجمعين أحدهما الآخر عند الشروق', 'أمر موسى عليه السلام بأن يضرب بعصاه البحر، فانفلق وكان كل فِرق كالجبل العظيم', 'طريق يابس في البحر', 'نجاة موسى عليه السلام ومن معه أجمعين، وإغراق فرعون وجنوده'],
    art: ['الشخصية التي تتحرك بها، وخط سيرها ومهامها', 'أشكال الناس والجنود وملابسهم وأعدادهم',
      'سقوطك في الزحام والرجل الذي يساعدك على النهوض', 'هيئة النور الأبيض وشكل العصا وحركتها: رمز فني لا وصف قرآني', 'هيئة فرعون وعربته وتفاصيل لقطة الغرق', 'شكل الصحراء والمباني والبحر وأبعادها ومدة العبور', 'الأصوات وحركة الكاميرا'],
    note: 'نبي الله موسى عليه السلام يُشار إلى حضوره بهيئة من نور أبيض فقط، بلا وجه ولا ملامح ولا صوت، وهي رمز فني لا تصوير لشخصه. ولا يُنسب إليه كلام خارج نص الآيات.',
  },
};

// The white light that stands for the Prophet's presence. Set to false to remove it everywhere.
export const SHOW_LIGHT = true;
// 'figure' = human-sized outline of light, 'orb' = shapeless glow
export const LIGHT_FORM = 'figure';

// Quality tiers. `auto` steps down if the frame rate is low.
export const QUALITY = {
  high:   { dpr: 1.75, shadow: 2048, people: 210, mist: 1700, drops: 1500, bloom: true,  rays: true,  terrainX: 74, terrainZ: 2.0, waterU: 120, waterZ: 300, army: 44, foot: 72, cloth: 44, near: 26, puffs: 420 },
  medium: { dpr: 1.35, shadow: 1024, people: 130, mist: 800,  drops: 700,  bloom: true,  rays: false, terrainX: 58, terrainZ: 2.6, waterU: 92,  waterZ: 230, army: 32, foot: 48, cloth: 30, near: 18, puffs: 260 },
  low:    { dpr: 1.0,  shadow: 1024, people: 80,  mist: 420,  drops: 300,  bloom: false, rays: false, terrainX: 46, terrainZ: 3.4, waterU: 72,  waterZ: 180, army: 24, foot: 32, cloth: 24, near: 12, puffs: 120 },
};
