/*
 * Authored handwriting foundations. Every lesson points at real characters whose stroke data
 * (Make Me a Hanzi / Hanzi Writer) is the demonstration; `npm run hanzi:build` checks each
 * example exists and that each stroke index and dominant direction is plausible.
 * Component notes give the conventional name and the meaning the component usually signals.
 * They are hints, not etymologies: no stories are invented about individual characters.
 */

export type StrokeLesson = {
    id: string; name: string; pinyin: string; english: string; how: string;
    /** Character and 0-based stroke index that demonstrates the stroke. */
    example: [string, number];
    /** More characters (introduced at HSK 1–2) that contain the stroke. */
    seeAlso: string[];
    compound?: true;
    /** Expected overall travel of the demo stroke, used by the data check: 'x+' left→right, 'y-' downwards. */
    travel?: Array<'x+' | 'x-' | 'y-' | 'y+'>;
};

export const STROKES: StrokeLesson[] = [
    { id: 'heng', name: '横', pinyin: 'héng', english: 'Horizontal', how: 'Left to right, rising very slightly.', example: ['一', 0], seeAlso: ['二', '三', '十'], travel: ['x+'] },
    { id: 'shu', name: '竖', pinyin: 'shù', english: 'Vertical', how: 'Straight down from the top.', example: ['十', 1], seeAlso: ['中', '山', '上'], travel: ['y-'] },
    { id: 'pie', name: '撇', pinyin: 'piě', english: 'Left-falling', how: 'From the top right down to the left, thinning out at the end.', example: ['人', 0], seeAlso: ['八', '大', '个'], travel: ['x-', 'y-'] },
    { id: 'na', name: '捺', pinyin: 'nà', english: 'Right-falling', how: 'From the top left down to the right, widening and then lifting off.', example: ['人', 1], seeAlso: ['八', '大', '天'], travel: ['x+', 'y-'] },
    { id: 'dian', name: '点', pinyin: 'diǎn', english: 'Dot', how: 'A short stroke pressed down and to the right.', example: ['六', 0], seeAlso: ['文', '主', '小'], travel: ['y-'] },
    { id: 'ti', name: '提', pinyin: 'tí', english: 'Rising', how: 'Short and quick, from the bottom left up to the right.', example: ['打', 2], seeAlso: ['我', '找', '冷'], travel: ['x+', 'y+'] },
    { id: 'hengzhe', name: '横折', pinyin: 'héngzhé', english: 'Horizontal–turn', how: 'Across to the right, then turn sharply and go straight down. One stroke, no lift.', example: ['口', 1], seeAlso: ['日', '中', '四'], compound: true },
    { id: 'hengpie', name: '横撇', pinyin: 'héngpiě', english: 'Horizontal–left-falling', how: 'Across to the right, then sweep down to the left.', example: ['又', 0], seeAlso: ['水', '友', '今'], compound: true },
    { id: 'henggou', name: '横钩', pinyin: 'hénggōu', english: 'Horizontal hook', how: 'Across to the right, then flick down to the left at the end.', example: ['买', 0], seeAlso: ['你', '字', '学'], compound: true },
    { id: 'shugou', name: '竖钩', pinyin: 'shùgōu', english: 'Vertical hook', how: 'Straight down, then flick up to the left.', example: ['小', 0], seeAlso: ['打', '水', '你'], compound: true },
    { id: 'shuti', name: '竖提', pinyin: 'shùtí', english: 'Vertical–rising', how: 'Down, then turn and rise up to the right.', example: ['以', 0], seeAlso: ['很', '长'], compound: true },
    { id: 'hengzhegou', name: '横折钩', pinyin: 'héngzhégōu', english: 'Horizontal–turn–hook', how: 'Across, turn down, then flick to the left at the bottom.', example: ['月', 1], seeAlso: ['们', '门', '同'], compound: true },
    { id: 'shuwangou', name: '竖弯钩', pinyin: 'shùwāngōu', english: 'Vertical–bend–hook', how: 'Down, curve smoothly to the right, then flick up.', example: ['七', 1], seeAlso: ['儿', '电', '先'], compound: true },
    { id: 'piezhe', name: '撇折', pinyin: 'piězhé', english: 'Left-falling–turn', how: 'Down to the left, then turn and rise to the right.', example: ['么', 1], seeAlso: ['会', '给', '去'], compound: true },
    { id: 'piedian', name: '撇点', pinyin: 'piědiǎn', english: 'Left-falling–dot', how: 'Down to the left, then turn back down to the right.', example: ['女', 0], seeAlso: ['好', '妈', '她'], compound: true },
    { id: 'wangou', name: '弯钩', pinyin: 'wāngōu', english: 'Curved hook', how: 'A gentle curve down, then flick to the left.', example: ['子', 1], seeAlso: ['字', '学', '好'], compound: true },
    { id: 'xiegou', name: '斜钩', pinyin: 'xiégōu', english: 'Slanted hook', how: 'A long curve down to the right, flicking up at the end.', example: ['我', 4], seeAlso: ['找', '钱', '戏'], compound: true },
    { id: 'wogou', name: '卧钩', pinyin: 'wògōu', english: 'Lying hook', how: 'A shallow curve to the right, flicking up toward the centre.', example: ['心', 1], seeAlso: ['想', '您', '怎'], compound: true },
    { id: 'shuzhe', name: '竖折', pinyin: 'shùzhé', english: 'Vertical–turn', how: 'Down, then turn sharply and go across to the right.', example: ['山', 1], seeAlso: ['每', '区'], compound: true },
    { id: 'shuwan', name: '竖弯', pinyin: 'shùwān', english: 'Vertical–bend', how: 'Down, then bend smoothly into a flat stroke to the right.', example: ['四', 3], seeAlso: ['西', '酒'], compound: true },
    { id: 'hengzhewangou', name: '横折弯钩', pinyin: 'héngzhéwāngōu', english: 'Horizontal–turn–bend–hook', how: 'Across, down, curve to the right, then flick up.', example: ['九', 1], seeAlso: ['几', '机'], compound: true },
    { id: 'hengpiewangou', name: '横撇弯钩', pinyin: 'héngpiěwāngōu', english: 'Horizontal–left-falling–curved hook', how: 'A small zig-zag: across, down-left, then a curve ending in a hook. Used in 阝.', example: ['队', 0], seeAlso: ['那', '都', '院'], compound: true },
    { id: 'shuzhezhegou', name: '竖折折钩', pinyin: 'shùzhézhégōu', english: 'Vertical–turn–turn–hook', how: 'Down, across, down again, then flick to the left.', example: ['马', 1], seeAlso: ['吗', '妈', '鸟'], compound: true },
    { id: 'hengzheti', name: '横折提', pinyin: 'héngzhétí', english: 'Horizontal–turn–rising', how: 'Across, down, then rise up to the right. The second stroke of 讠.', example: ['说', 1], seeAlso: ['认', '话', '语'], compound: true },
    { id: 'hengzhezhepie', name: '横折折撇', pinyin: 'héngzhézhépiě', english: 'Horizontal–turn–turn–left-falling', how: 'Two small zig-zags, ending in a sweep to the left. The middle stroke of 辶.', example: ['这', 5], seeAlso: ['还', '进', '道'], compound: true },
    { id: 'hengxiegou', name: '横斜钩', pinyin: 'héngxiégōu', english: 'Horizontal–slanted hook', how: 'Across, then a long slanted curve down to the right with a hook.', example: ['风', 1], seeAlso: ['飞'], compound: true },
    { id: 'hengzhewan', name: '横折弯', pinyin: 'héngzhéwān', english: 'Horizontal–turn–bend', how: 'Across, down, then bend into a flat stroke to the right, without a hook.', example: ['没', 4], seeAlso: ['朵'], compound: true },
    { id: 'shuzhepie', name: '竖折撇', pinyin: 'shùzhépiě', english: 'Vertical–turn–left-falling', how: 'Down, across, then sweep down to the left.', example: ['专', 2], seeAlso: ['转'], compound: true },
];

export type OrderRule = { id: string; rule: string; english: string; examples: string[]; note: string; exception?: true };
export const ORDER_RULES: OrderRule[] = [
    { id: 'heng-shu', rule: '先横后竖', english: 'Horizontal before vertical', examples: ['十', '土'], note: 'When a horizontal and a vertical cross, the horizontal usually comes first.' },
    { id: 'pie-na', rule: '先撇后捺', english: 'Left-falling before right-falling', examples: ['人', '八', '大'], note: 'When 撇 and 捺 meet or pair up, write the 撇 first.' },
    { id: 'top-bottom', rule: '从上到下', english: 'Top to bottom', examples: ['三', '字'], note: 'Upper strokes and upper components come first.' },
    { id: 'left-right', rule: '从左到右', english: 'Left to right', examples: ['川', '好'], note: 'Left strokes and left components come first.' },
    { id: 'outside-inside', rule: '从外到内', english: 'Outside before inside', examples: ['月', '同', '问'], note: 'Write the frame (top and sides) before what is inside it.' },
    { id: 'inside-close', rule: '先里头后封口', english: 'Fill inside, then close', examples: ['日', '回', '国'], note: 'In a closed box, the bottom stroke that seals it comes last.' },
    { id: 'middle-sides', rule: '先中间后两边', english: 'Middle before sides', examples: ['小', '水'], note: 'When a centre stroke has small strokes on both sides, the centre comes first.' },
    { id: 'dot-last', rule: '右上点最后写', english: 'A top-right dot comes last', examples: ['我', '书'], note: 'Exception: a dot at the top right is usually written at the very end.', exception: true },
    { id: 'walk-last', rule: '辶、廴最后写', english: '辶 is written last', examples: ['这', '进', '远'], note: 'Exception: although it sits on the left, the 辶 component is written after the part it carries.', exception: true },
    { id: 'base-last', rule: '底横最后写', english: 'The bottom horizontal comes last', examples: ['王', '生'], note: 'Exception to horizontal-before-vertical: a vertical that stops on a bottom horizontal is written before it.', exception: true },
    { id: 'through-last', rule: '贯穿竖最后写', english: 'A vertical through the middle comes last', examples: ['中', '半'], note: 'A vertical that runs through the whole character is written after the strokes it crosses.', exception: true },
];

export type Structure = { id: string; ops: string[]; name: string; english: string; examples: string[]; tip: string };
export const STRUCTURES: Structure[] = [
    { id: 'single', ops: ['⿻', '？'], name: '独体字', english: 'Single unit', examples: ['人', '大', '中'], tip: 'One unit that cannot be split into side-by-side parts. Centre it and use most of the box.' },
    { id: 'lr', ops: ['⿰'], name: '左右结构', english: 'Left–right', examples: ['你', '好', '们'], tip: 'Both parts share the height. The narrower part (often the left) gives way, and the two sit close together.' },
    { id: 'lmr', ops: ['⿲'], name: '左中右结构', english: 'Left–middle–right', examples: ['班', '微'], tip: 'Three slim columns. Squeeze each part so the whole stays square.' },
    { id: 'tb', ops: ['⿱'], name: '上下结构', english: 'Top–bottom', examples: ['字', '是', '思'], tip: 'Parts share the width. Keep the top compact so the bottom has room to carry the weight.' },
    { id: 'tmb', ops: ['⿳'], name: '上中下结构', english: 'Top–middle–bottom', examples: ['高', '亮'], tip: 'Three flat layers. Keep each layer short so the character does not grow too tall.' },
    { id: 'enclose', ops: ['⿴'], name: '全包围结构', english: 'Full enclosure', examples: ['国', '回', '四'], tip: 'Frame first, then the inside, then seal the bottom. Leave even space around the inner part.' },
    { id: 'three-side', ops: ['⿵', '⿶', '⿷'], name: '三面包围结构', english: 'Three-sided enclosure', examples: ['问', '同', '医'], tip: 'The frame opens on one side. Fit the inner part snugly without touching the frame.' },
    { id: 'two-side', ops: ['⿸', '⿹', '⿺'], name: '两面包围结构', english: 'Two-sided enclosure', examples: ['床', '包', '这'], tip: 'One part wraps a corner of the other. The wrapped part tucks into the open corner.' },
];

export type Component = { c: string; name: string; pinyin: string; meaning: string; note?: string };
/** Common components, ordered roughly by how many HSK characters use them. */
export const COMPONENTS: Component[] = [
    { c: '口', name: '口字旁', pinyin: 'kǒuzìpáng', meaning: 'mouth; speaking, eating, sounds', note: 'Also the shape of many particles such as 吗 and 呢.' },
    { c: '扌', name: '提手旁', pinyin: 'tíshǒupáng', meaning: 'hand; actions done by hand', note: 'The last stroke is a rising 提, not a horizontal.' },
    { c: '氵', name: '三点水', pinyin: 'sāndiǎnshuǐ', meaning: 'water; liquids', note: 'Two dots and a rising stroke.' },
    { c: '木', name: '木字旁', pinyin: 'mùzìpáng', meaning: 'tree; wood', note: 'On the left, the last stroke becomes a dot so the right part has room.' },
    { c: '亻', name: '单人旁', pinyin: 'dānrénpáng', meaning: 'person', note: 'The side form of 人.' },
    { c: '艹', name: '草字头', pinyin: 'cǎozìtóu', meaning: 'grass; plants' },
    { c: '土', name: '提土旁', pinyin: 'títǔpáng', meaning: 'earth; ground', note: 'On the left, the last stroke rises (提).' },
    { c: '讠', name: '言字旁', pinyin: 'yánzìpáng', meaning: 'speech; words', note: 'The side form of 言.' },
    { c: '纟', name: '绞丝旁', pinyin: 'jiǎosīpáng', meaning: 'silk; thread; connection' },
    { c: '⺼', name: '月字旁', pinyin: 'yuèzìpáng', meaning: 'body; flesh', note: 'Looks like 月 (moon). In characters for body parts it comes from 肉 (meat).' },
    { c: '日', name: '日字旁', pinyin: 'rìzìpáng', meaning: 'sun; day; time' },
    { c: '辶', name: '走之底', pinyin: 'zǒuzhīdǐ', meaning: 'walking; movement', note: 'Written last, after the part it carries.' },
    { c: '忄', name: '竖心旁', pinyin: 'shùxīnpáng', meaning: 'heart; feelings', note: 'The side form of 心. Write the dots before the vertical.' },
    { c: '贝', name: '贝字旁', pinyin: 'bèizìpáng', meaning: 'shell; money; value' },
    { c: '女', name: '女字旁', pinyin: 'nǚzìpáng', meaning: 'woman', note: 'On the left, the last stroke becomes a rising 提.' },
    { c: '宀', name: '宝盖头', pinyin: 'bǎogàitóu', meaning: 'roof; house' },
    { c: '心', name: '心字底', pinyin: 'xīnzìdǐ', meaning: 'heart; mind; feelings' },
    { c: '阝', name: '耳刀旁', pinyin: 'ěrdāopáng', meaning: 'on the left: hill, place; on the right: town' },
    { c: '火', name: '火字旁', pinyin: 'huǒzìpáng', meaning: 'fire; heat' },
    { c: '又', name: '又字旁', pinyin: 'yòuzìpáng', meaning: 'hand (as a component)' },
    { c: '钅', name: '金字旁', pinyin: 'jīnzìpáng', meaning: 'metal', note: 'The side form of 金.' },
    { c: '目', name: '目字旁', pinyin: 'mùzìpáng', meaning: 'eye; seeing' },
    { c: '刂', name: '立刀旁', pinyin: 'lìdāopáng', meaning: 'knife; cutting', note: 'The side form of 刀, on the right.' },
    { c: '禾', name: '禾木旁', pinyin: 'hémùpáng', meaning: 'grain; crops' },
    { c: '力', name: '力字旁', pinyin: 'lìzìpáng', meaning: 'strength; effort' },
    { c: '王', name: '王字旁', pinyin: 'wángzìpáng', meaning: 'jade (as a component)', note: 'On the left, the last stroke rises.' },
    { c: '⺮', name: '竹字头', pinyin: 'zhúzìtóu', meaning: 'bamboo' },
    { c: '攵', name: '反文旁', pinyin: 'fǎnwénpáng', meaning: 'action; striking' },
    { c: '足', name: '足字旁', pinyin: 'zúzìpáng', meaning: 'foot; walking', note: 'On the left it is written as ⻊.' },
    { c: '疒', name: '病字旁', pinyin: 'bìngzìpáng', meaning: 'illness' },
    { c: '广', name: '广字旁', pinyin: 'guǎngzìpáng', meaning: 'building; shelter' },
    { c: '巾', name: '巾字旁', pinyin: 'jīnzìpáng', meaning: 'cloth' },
    { c: '虫', name: '虫字旁', pinyin: 'chóngzìpáng', meaning: 'insect; small creature' },
    { c: '页', name: '页字旁', pinyin: 'yèzìpáng', meaning: 'head', note: 'As a character on its own, 页 means page.' },
    { c: '米', name: '米字旁', pinyin: 'mǐzìpáng', meaning: 'rice; grain' },
    { c: '冖', name: '秃宝盖', pinyin: 'tūbǎogài', meaning: 'cover' },
    { c: '车', name: '车字旁', pinyin: 'chēzìpáng', meaning: 'vehicle' },
    { c: '马', name: '马字旁', pinyin: 'mǎzìpáng', meaning: 'horse', note: 'Often gives the sound ma, as in 吗 and 妈.' },
    { c: '犭', name: '反犬旁', pinyin: 'fǎnquǎnpáng', meaning: 'animal' },
    { c: '彳', name: '双人旁', pinyin: 'shuāngrénpáng', meaning: 'step; going', note: 'Not related to 亻 except in shape.' },
    { c: '饣', name: '食字旁', pinyin: 'shízìpáng', meaning: 'food; eating', note: 'The side form of 食.' },
    { c: '门', name: '门字框', pinyin: 'ménzìkuàng', meaning: 'door; gate' },
    { c: '礻', name: '示字旁', pinyin: 'shìzìpáng', meaning: 'ritual; blessing', note: 'One dot. Compare 衤, which has two.' },
    { c: '衤', name: '衣字旁', pinyin: 'yīzìpáng', meaning: 'clothing', note: 'Two dots. Compare 礻, which has one.' },
    { c: '冫', name: '两点水', pinyin: 'liǎngdiǎnshuǐ', meaning: 'ice; cold' },
    { c: '灬', name: '四点底', pinyin: 'sìdiǎndǐ', meaning: 'fire; heat' },
    { c: '雨', name: '雨字头', pinyin: 'yǔzìtóu', meaning: 'rain; weather' },
    { c: '穴', name: '穴宝盖', pinyin: 'xuébǎogài', meaning: 'cave; hole' },
    { c: '欠', name: '欠字旁', pinyin: 'qiànzìpáng', meaning: 'breath; opening the mouth' },
    { c: '皿', name: '皿字底', pinyin: 'mǐnzìdǐ', meaning: 'dish; container' },
    { c: '囗', name: '方框', pinyin: 'fāngkuàng', meaning: 'enclosure', note: 'A frame that surrounds another part, as in 国.' },
    { c: '尸', name: '尸字头', pinyin: 'shīzìtóu', meaning: 'body; house' },
    { c: '走', name: '走字旁', pinyin: 'zǒuzìpáng', meaning: 'walking; running', note: 'Unlike 辶, it is written first.' },
];

export type Confusable = { set: string[]; tip: string };
/** Look-alike characters. Members outside the HSK reading list appear only as distractors. */
export const CONFUSABLES: Confusable[] = [
    { set: ['土', '士'], tip: '土 (earth) has the longer bottom horizontal; 士 (scholar) has the longer top one.' },
    { set: ['未', '末'], tip: '未 (not yet) has the shorter top horizontal; 末 (end) has the longer top one.' },
    { set: ['人', '入'], tip: '人 starts with the long left stroke; in 入 the left stroke is short and the right stroke is long.' },
    { set: ['日', '目'], tip: '日 has two spaces inside; 目 has three and is taller.' },
    { set: ['已', '己', '巳'], tip: '己 is open at the top left; 已 is half closed; 巳 is fully closed.' },
    { set: ['大', '太', '犬'], tip: '太 has a dot at the bottom; 犬 has a dot at the top right.' },
    { set: ['王', '玉', '主'], tip: '玉 adds a dot at the bottom right; 主 adds a dot on top.' },
    { set: ['天', '夫'], tip: 'In 夫 the 撇 pokes up through the top horizontal; in 天 it starts below it.' },
    { set: ['白', '百', '自'], tip: '百 adds a horizontal on top of 白; 自 has a short 撇 on top and three spaces inside.' },
    { set: ['牛', '午'], tip: 'The vertical of 牛 pokes through the top; in 午 it does not.' },
    { set: ['千', '干', '于'], tip: '千 starts with a 撇; 干 has two horizontals and a straight vertical; 于 ends in a hook.' },
    { set: ['买', '卖'], tip: '卖 (sell) has 十 on top of 买 (buy).' },
    { set: ['问', '间', '向'], tip: '问 has 口 inside 门; 间 has 日; 向 is not 门 at all.' },
    { set: ['今', '令', '会'], tip: '令 is 今 plus one more dot at the bottom; 会 has 云 under 人.' },
    { set: ['休', '体'], tip: '休 (rest) is 亻 + 木; 体 (body) is 亻 + 本, with the extra horizontal.' },
    { set: ['力', '刀', '九'], tip: '力 pokes through the top; 刀 does not; 九 ends with a curve to the right.' },
    { set: ['儿', '几'], tip: '几 has a cover on top; 儿 is open.' },
    { set: ['木', '本', '术'], tip: '本 adds a short horizontal near the bottom; 术 adds a dot at the top right.' },
    { set: ['鸟', '乌', '马'], tip: '鸟 (bird) has a dot for the eye; 乌 has none; 马 is a different shape.' },
    { set: ['贝', '见'], tip: '贝 ends in a dot; 见 ends in a 竖弯钩.' },
    { set: ['田', '由', '甲', '申'], tip: 'Watch the vertical: 由 pokes out at the top, 甲 at the bottom, 申 at both ends.' },
    { set: ['住', '往', '注'], tip: 'Left parts differ: 住 亻 (person), 往 彳 (going), 注 氵 (water).' },
    { set: ['快', '块'], tip: '快 (fast) has 忄; 块 (piece) has 土.' },
    { set: ['做', '作'], tip: '做 has 故 on the right; 作 has 乍.' },
    { set: ['他', '她', '它'], tip: '他 has 亻 (person), 她 has 女 (woman), 它 has 宀 (roof).' },
    { set: ['观', '现'], tip: '观 has 又 on the left; 现 has 王.' },
    { set: ['找', '我'], tip: '找 starts with 扌 (hand); 我 starts with a 撇.' },
    { set: ['东', '车'], tip: '东 ends with two short strokes at the bottom (撇 and 点); 车 ends with a straight vertical.' },
];
