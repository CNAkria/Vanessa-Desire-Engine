// modules/wardrobe_manager.js — Independent 4-slot pure clothing wardrobe with IndexedDB persistence (Module 3)

import { WARDROBE_DB_NAME, WARDROBE_STORE_NAME } from './config.js';
import { getChatState, saveChatState, getCurrentCharacterName, getUserName } from './storage.js';

export const OUTER_PRESETS = [
    { id: 'jk_sailor', name: 'JK西式水手服百褶裙', text: '深藏青色收腰西式水手服短上衣，白色双道绀色领襟系酒红领结，配高腰格子百褶短裙，裙摆落在腿根下方三寸。' },
    { id: 'cn_tracksuit', name: '中式蓝白运动校服', text: '略宽松的蓝白拼色立领拉链运动校服外套，内搭纯白修身圆领棉T恤，下身为带侧边双白条纹的藏青运动长裤。' },
    { id: 'strap_pleat', name: '经典背带百褶短裙校服', text: '奶白色荷叶边立领雪纺衬衫，外穿深灰毛呢高腰细背带百褶短裙，金属排扣顺腰线整齐扣合。' },
    { id: 'ol_suit', name: '修身黑西装包臀OL套裙', text: '剪裁利落的炭黑单粒扣修身西装外套，内衬微光泽象牙白真丝衬衫，配高腰后开叉黑色紧身包臀一步裙。' },
    { id: 'ice_gown', name: '冰蓝高开叉丝绸晚礼服', text: '贴合身线的冰蓝色重磅真丝斜肩晚礼服长裙，露背细带交错收腰，左侧裙摆自大腿中段开出流畅高叉。' },
    { id: 'bf_shirt', name: '男友风宽大白衬衫', text: '偏大两码的纯棉宽大白色长袖衬衫，袖口随意挽至小臂，下摆堪堪遮过臀峰，领口最上方两粒纽扣自然散开。' },
    { id: 'maid_classic', name: '传统黑白荷叶边女仆装', text: '哑光黑丝绒泡泡袖收腰连衣裙，胸前与袖口缀满洁白细褶蕾丝花边，腰间系纯白宽带蝴蝶结半身围裙。' },
    { id: 'bunny_patent', name: '漆皮高叉兔女郎连体衣', text: '高光泽黑色漆皮无肩带鱼骨塑腰高叉连体衣，胸口饰白色硬挺领结与袖扣，腰后点缀柔软白色绒毛圆尾。' },
    { id: 'nun_habit', name: '严整长袍修女制服', text: '垂坠厚重的深黑长袖修女长袍，配浆洗挺括的纯白领巾与头纱，腰间垂落银色十字链饰，侧面暗藏长开叉。' },
    { id: 'latex_suit', name: '全包亮面紧身乳胶衣', text: '镜面黑高弹贴身连体乳胶衣，自颈部包覆至手腕与脚踝，沿着脊椎与腹股沟设有精致隐藏式双头金属拉链。' },
    { id: 'gym_leotard', name: '紧身高叉运动体操服', text: '高弹深藏青色哑光氨纶紧身竞技体操服，背心式宽肩带贴紧肩胛，腿部高叉剪裁清晰勾勒腰胯曲线。' },
    { id: 'shark_hoodie', name: '鲨鱼裤配短款露脐卫衣', text: '浅灰短款微宽松连帽露脐卫衣，下身搭配高腰哑光黑弹力鲨鱼紧身裤，完整贴合臀腿轮廓。' },
    { id: 'knit_dress', name: '针织露肩毛衣裙', text: '燕麦色粗罗纹软糯针织一字露肩紧身毛衣裙，长袖盖过半个手背，裙长紧裹胯部落至大腿中段。' },
    { id: 'qipao_velvet', name: '墨绿丝绒修身旗袍', text: '墨绿色真丝暗纹立领短袖修身旗袍，斜襟缀手工盘扣，腰臀收省贴合身形，双侧裙摆开叉至大腿上段。' },
    { id: 'trench_office', name: '卡其长风衣配高领针织', text: '挺括双排扣卡其色过膝风衣，腰带在细腰处利落收紧，内搭黑色修身薄款半高领针织衫与格纹短裙。' },
    { id: 'sport_tennis', name: '纯白网球百褶运动套装', text: '修身纯白无袖拉链立领运动上衣，下配高腰白色双层百褶网球短裙，清爽利落贴合腰身。' },
    { id: 'slip_silk', name: '酒红真丝吊带睡裙', text: '轻薄垂滑的酒红色真丝细吊带睡裙，V形领口镶嵌同色睫毛蕾丝，裙摆随步履轻贴大腿晃动。' },
    { id: 'leather_biker', name: '短款机车皮衣配紧身牛仔', text: '哑光黑斜拉链短款小羊皮机车夹克，内搭黑色挂脖露腰背心，配高腰水洗黑贴身弹力牛仔裤。' },
    { id: 'lounge_cardigan', name: '居家软棉开衫配热裤', text: '米白色薄款长袖软棉针织开衫，内搭淡灰纯棉细肩带背心与低腰棉质家居短热裤。' },
];

export const LINGERIE_PRESETS = [
    { id: 'white_cotton', name: '纯白棉质少女内衣', text: '无钢圈纯白细棉柔软文胸，中央缀米粒大小白色缎面蝴蝶结，配同套低腰纯棉平角内裤。' },
    { id: 'black_lace', name: '黑色半透蕾丝钢圈成套内衣', text: '黑色半透花卉刺绣蕾丝带钢圈聚拢文胸，肩带轻细，配同系列镂空蕾丝边三角内裤。' },
    { id: 'pink_satin_thong', name: '淡粉缎面系带丁字裤', text: '柔滑淡樱粉色丝缎无衬薄杯文胸，配两侧可抽解细缎带蝴蝶结的低腰丁字裤。' },
    { id: 'front_clasp', name: '前扣式聚拢无肩带文胸', text: '酒红色光面抹胸前扣聚拢文胸，中央配有精致金属磁扣，下身搭配无痕同色低腰三角裤。' },
    { id: 'pearl_crotchless', name: '开裆珍珠细链情趣内裤', text: '黑色镂空细带交叉框架式文胸，下身搭配裆部悬垂一串温润微凉珍珠细链的开裆情趣内裤。' },
    { id: 'sheer_mesh', name: '烟灰轻纱无衬透视套组', text: '烟灰色超薄双层网纱无海绵三角软杯文胸，隐约透出肌肤轮廓，配高腰细网纱包裹式内裤。' },
    { id: 'commando', name: '真空未穿内衣裤', text: '外装之下保持完全真空状态，未穿戴任何文胸与内裤，面料直接贴合皮肤。' },
];

export const HOSIERY_PRESETS = [
    { id: 'matte_15d_redsole', name: '超薄15D哑光黑丝配红底细高跟', text: '双腿覆以均匀透肤的15D超薄哑光黑丝连裤袜，脚踩十厘米漆皮尖头红底细高跟鞋。' },
    { id: 'gloss_nude_pumps', name: '油亮肉色连裤袜配浅口OL单鞋', text: '微带丝光质感的自然肉色油亮连裤袜，足尖加固细腻，配米裸色低跟浅口通勤皮鞋。' },
    { id: 'white_thigh_maryjane', name: '纯白过膝长筒袜配玛丽珍皮鞋', text: '柔软天鹅绒质地纯白过膝长筒袜，袜口在大腿上段勒出柔和弧度，配黑漆皮圆头一字扣玛丽珍鞋。' },
    { id: 'tabi_socks', name: '日式白足袋分趾袜', text: '洁白挺括的纯棉分趾足袋短袜，贴合脚背与足弓线条，后踝以细小金属搭扣扣紧。' },
    { id: 'silicone_lace_black', name: '大腿蕾丝硅胶防滑黑丝', text: '带宽边繁复花纹蕾丝与内侧防滑硅胶条的黑色长筒吊带袜，大腿根留出一段雪白绝对领域。' },
    { id: 'patent_thigh_boots', name: '漆皮过膝芭蕾超高跟长靴', text: '修腿贴合的黑色亮面漆皮过膝弹力长靴，内侧全长拉链，配纤细十二厘米超高跟。' },
    { id: 'ankle_crew_loafers', name: '纯棉堆堆中筒袜配乐福鞋', text: '微皱堆叠在脚踝处的米白纯棉中筒袜，配深棕哑光皮质厚底学院风乐福鞋。' },
    { id: 'barefoot', name: '赤足裸腿未穿鞋袜', text: '双腿与双足完全裸露未穿任何丝袜与鞋靴，呈现自然干净的足踝线条。' },
];

export const CONDITION_PRESETS = [
    '穿戴整齐完好',
    '领口微敞半褪凌乱',
    '裙推腰际内裤拨偏（半穿半脱）',
    '丝袜撕裂衣衫破损',
    '全身赤裸仅留鞋袜',
];

// Fallback in-memory outfit store when IndexedDB is unavailable (Node tests)
const memorySavedOutfits = new Map();

function openWardrobeDb() {
    if (typeof indexedDB === 'undefined') {
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        try {
            const req = indexedDB.open(WARDROBE_DB_NAME, 1);
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(WARDROBE_STORE_NAME)) {
                    db.createObjectStore(WARDROBE_STORE_NAME, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

export async function listSavedOutfits() {
    const db = await openWardrobeDb();
    if (!db) {
        return [...memorySavedOutfits.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(WARDROBE_STORE_NAME, 'readonly');
            const store = tx.objectStore(WARDROBE_STORE_NAME);
            const req = store.getAll();
            req.onsuccess = () => {
                const list = Array.isArray(req.result) ? req.result : [];
                resolve(list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
            };
            req.onerror = () => resolve([]);
        } catch {
            resolve([]);
        }
    });
}

export async function saveNamedOutfit(name, slotData) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const record = {
        id: `outfit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        outer: String(slotData?.outer || ''),
        lingerie: String(slotData?.lingerie || ''),
        hosiery: String(slotData?.hosiery || ''),
        condition: String(slotData?.condition || '穿戴整齐完好'),
        updatedAt: Date.now(),
    };

    const db = await openWardrobeDb();
    if (!db) {
        memorySavedOutfits.set(record.id, record);
        return record;
    }
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(WARDROBE_STORE_NAME, 'readwrite');
            tx.objectStore(WARDROBE_STORE_NAME).put(record);
            tx.oncomplete = () => resolve(record);
            tx.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

export async function deleteSavedOutfit(id) {
    if (!id) return false;
    const db = await openWardrobeDb();
    if (!db) {
        return memorySavedOutfits.delete(id);
    }
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(WARDROBE_STORE_NAME, 'readwrite');
            tx.objectStore(WARDROBE_STORE_NAME).delete(id);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
        } catch {
            resolve(false);
        }
    });
}

export function getActiveWardrobeSlot() {
    const w = getChatState().wardrobe;
    const key = w.target === 'user' ? 'user' : 'character';
    return w.slots[key];
}

export function setWardrobeSlotField(field, value) {
    const cs = getChatState();
    const key = cs.wardrobe.target === 'user' ? 'user' : 'character';
    cs.wardrobe.slots[key][field] = String(value || '');
    saveChatState();
    return cs.wardrobe.slots[key];
}

function formatOneSlot(ownerLabel, slot) {
    if (!slot) return '';
    const pieces = [];
    if (slot.outer && slot.outer.trim()) pieces.push(`外穿主装：${slot.outer.trim()}`);
    if (slot.lingerie && slot.lingerie.trim()) pieces.push(`内衣裤：${slot.lingerie.trim()}`);
    if (slot.hosiery && slot.hosiery.trim()) pieces.push(`丝袜与鞋靴：${slot.hosiery.trim()}`);
    if (pieces.length === 0) return '';
    if (slot.condition && slot.condition.trim()) pieces.push(`当前着装状态：${slot.condition.trim()}`);
    return `【${ownerLabel}当前实际着装】${pieces.join('；')}`;
}

/**
 * Build pure clothing lock prompt. Strictly returns '' when lockInject is false.
 */
export function buildWardrobeLockPrompt(wardrobeOverride = null) {
    const w = wardrobeOverride || getChatState().wardrobe;
    if (!w || !w.lockInject) return '';

    const charLabel = w.selectedChar || getCurrentCharacterName();
    const userLabel = getUserName();

    const blocks = [];
    const charBlock = formatOneSlot(charLabel, w.slots?.character);
    if (charBlock) blocks.push(charBlock);
    const userBlock = formatOneSlot(userLabel, w.slots?.user);
    if (userBlock) blocks.push(userBlock);

    if (blocks.length === 0) return '';
    return `[独立衣柜当前着装锁定（仅描述服饰现状与穿脱物理连贯性，不干预剧情走向）]\n${blocks.join('\n')}`;
}
