// modules/item_play_terminal.js — X15 darknet gadget gacha & categorized pose/play inspiration deck (Module 4)

import { enqueueItemToMicro, enqueuePoseToMicro } from './micro_director.js';

export const X15_GADGETS = [
    { id: 'x15_01', tier: '常规', name: '静音贴身远程跳蛋', effect: '隐匿穿戴在贴身衣物内，随时远程调节脉冲震动频率，日常对话中强装镇定' },
    { id: 'x15_02', tier: '常规', name: '恒温金属重力乳夹', effect: '带微凉恒温金属夹口与细碎垂链，随动作轻微拉扯乳尖放大酥麻痛感' },
    { id: 'x15_03', tier: '常规', name: '低温芳香调教蜡烛', effect: '42度低温熔融安全蜡液，沿着锁骨、腰窝与大腿内侧滴落凝固带出温差战栗' },
    { id: 'x15_04', tier: '常规', name: '微热催情体香精油', effect: '涂抹肌肤后散发绵密温热与淡淡甜腻体香，大幅放大指尖滑擦与黏膜敏感度' },
    { id: 'x15_05', tier: '进阶', name: '透气镂空贞操锁笼', effect: '贴合锁死勃起与自主释放空间，钥匙完全由上位者随身保管与戏弄' },
    { id: 'x15_06', tier: '进阶', name: '单向透视落地镜幕', effect: '房内如普通明镜清晰映出全部失态细节，镜外却可无死角静静审视' },
    { id: 'x15_07', tier: '常规', name: '变频负压吸吮器', effect: '精准包裹敏感凸起形成有节奏的真空波浪吸吮，几轮便令双腿发软' },
    { id: 'x15_08', tier: '常规', name: '柔滑真丝紧缚绳束', effect: '不伤肤的深色宽真丝缚带，勾勒出胸腰勒痕并限制双腕反剪动弹' },
    { id: 'x15_09', tier: '常规', name: '温感高拉丝润滑凝露', effect: '高粘稠透明水润凝胶，涂抹后拉出晶亮水丝并放大每一下摩擦水声' },
    { id: 'x15_10', tier: '常规', name: '轻羽与软皮双面拍', effect: '一端以轻柔羽毛扫过敏感痒处，一端以清脆软皮拍击臀肉形成冰火反差' },
    { id: 'x15_11', tier: '进阶', name: '细链口衔与硅胶开口器', effect: '轻巧固定唇齿张开角度，令说话变得含糊漏风并自然垂落晶莹津液' },
    { id: 'x15_12', tier: '进阶', name: '隐藏式硅胶尾塞', effect: '光滑圆润水滴型尾塞，日常行走坐卧间持续在后庭深处带来隐秘异物饱胀感' },
    { id: 'x15_13', tier: '常规', name: '遮光真丝压花眼罩', effect: '彻底遮蔽视觉令听觉、嗅觉与肌肤触觉瞬间成倍放大，无法预判下一记触碰' },
    { id: 'x15_14', tier: '进阶', name: '可调间距金属分腿杆', effect: '将双踝固定在恰到好处的敞开角度，彻底剥夺并拢双腿遮掩的本能退路' },
    { id: 'x15_15', tier: '常规', name: '冰火双感温差玻璃棒', effect: '预先冰镇或温热的光滑水晶棒，沿着大腿内侧与入口轻压制造强烈温差颤栗' },
    { id: 'x15_16', tier: '进阶', name: '声控节奏震动内裤', effect: '内置微型拾音模块，周围对话声或自身喘息越响，贴身震动便越发剧烈' },
    { id: 'x15_17', tier: '常规', name: '软皮金扣颈环与细牵链', effect: '贴合纤细脖颈的哑光软皮项圈，微一扯动细链便能精准掌控仰头角度' },
    { id: 'x15_18', tier: '进阶', name: '仿生微电流贴片', effect: '低频安全酥麻脉冲贴于腰腹或大腿内侧，带来不受控的细密肌肉抽搐' },
    { id: 'x15_19', tier: '常规', name: '便携延时喷雾与冰凉凝霜', effect: '延长耐力拉锯战或局部激发冰凉刺痒，把寸止节奏掌控到分秒不差' },
    { id: 'x15_20', tier: '进阶', name: '镂空蕾丝绑带手铐', effect: '精致蕾丝外壳内嵌稳固扣环，将双手扣于床头或腰后兼顾美感与无力感' },
    { id: 'x15_21', tier: '常规', name: '可食蜂蜜味涂抹唇膏', effect: '在锁骨、胸口与耳垂留下淡淡清甜香气，诱导唇舌一路细密舔舐寻味' },
    { id: 'x15_22', tier: '进阶', name: '感应计次倒数项坠', effect: '记录高潮或喘息次数的小巧挂坠，未达指定次数便不准结束本轮调教' },
    { id: 'x15_23', tier: '常规', name: '软绒护膝与足踝缚带', effect: '垫于硬质地板并轻轻束起脚踝，便于长时间维持跪姿侍奉或后入受力' },
    { id: 'x15_24', tier: '进阶', name: '半透水溶贴身情趣衣', effect: '遇温水或潮湿体液逐渐软化化开，在浴室或大汗淋漓间上演缓慢暴露戏码' },
];

export const POSE_DECK_CATEGORIES = [
    {
        id: 'duo_poses',
        label: '双人体位 (24款)',
        items: [
            { id: 'pose_d01', name: '传教士深压', brief: '十指交扣正面深压，视线零距离对视感受每次贯穿震颤' },
            { id: 'pose_d02', name: '后入跪趴', brief: '双膝跪撑塌腰翘臀，清晰展露背脊弧度与臀浪拍击' },
            { id: 'pose_d03', name: '女牛仔骑乘', brief: '面对面跨坐上位自主起伏，腰肢画圈研磨掌控节奏' },
            { id: 'pose_d04', name: '反向骑乘', brief: '背向跨坐上下吞吐，将摇曳臀肉与结合处尽数呈现眼前' },
            { id: 'pose_d05', name: '火车便当悬抱', brief: '双臂托住腿弯凌空抱起，借助自身重力沉沉坐到最深处' },
            { id: 'pose_d06', name: '芭蕾舞者单腿站立', brief: '靠墙单腿高抬挂在腰侧，纤细绷直的腿线在摇晃中勉力支撑' },
            { id: 'pose_d07', name: '侧卧汤匙贴身', brief: '紧密贴合后背侧躺进出，腾出双手爱抚胸口并在耳畔低语' },
            { id: 'pose_d08', name: '折腿压胸种付', brief: '双腿高折压向肩胸，以极限角度直叩宫颈深处无处闪躲' },
            { id: 'pose_d09', name: '把尿式悬抱', brief: '背靠胸膛双手抄起腿弯分开悬空，毫无遮挡直面镜面或视线' },
            { id: 'pose_d10', name: '桌沿仰卧抬腿', brief: '臀部悬于桌面边缘双腿架上肩膀，站立俯身强力直捣' },
            { id: 'pose_d11', name: '坐姿面对面莲花抱', brief: '坐在腿上紧紧环颈贴胸，依靠骨盆微幅前后顶磨加深贴合' },
            { id: 'pose_d12', name: '伏床俯卧压操', brief: '整个人平伏趴在床面，双腿并拢被从后上方沉重压紧摩擦' },
            { id: 'pose_d13', name: '单腿架肩侧入', brief: '半侧躺将上方一腿高架肩头，兼顾深顶角度与清晰脸部表情' },
            { id: 'pose_d14', name: '椅背反跨俯身', brief: '双手抓紧椅背俯身借力，后入节奏稳重且方便顺手轻拍臀肉' },
            { id: 'pose_d15', name: '床边反弓垂头', brief: '上身略微垂落床沿脖颈后仰，呼吸与喘息变得格外清澈急促' },
            { id: 'pose_d16', name: '跪坐深埋研磨', brief: '整根没入后不急于抽离，紧贴耻丘小幅度画圈挤压敏感内壁' },
            { id: 'pose_d17', name: '壁咚后贴站立', brief: '手掌按在墙面或落地窗玻璃上，从后方微微垫脚直入摇晃' },
            { id: 'pose_d18', name: '剪刀交错斜入', brief: '双腿如剪刀般交错绕紧，以偏斜角度精准刮擦前壁敏感区' },
            { id: 'pose_d19', name: '俯撑推车式', brief: '双臂撑地由后方提起双腿，悬空晃动带来强烈的失衡依赖感' },
            { id: 'pose_d20', name: '高位床柱攀附', brief: '双手向上抓紧床头栏杆挺胸承接，拉直腰腹线条尽显娇态' },
            { id: 'pose_d21', name: '沙发扶手仰靠', brief: '肩背靠在沙发扶手将腰臀垫高，轻松迎来持续高速顶撞' },
            { id: 'pose_d22', name: '浴缸边缘跨坐', brief: '水波随着起伏不断拍打腰腹，温热水声与黏腻撞击声交织' },
            { id: 'pose_d23', name: '屈膝侧抱深吻', brief: '侧身面对面紧贴唇舌交缠，双膝轻抬以温柔绵长节奏推进' },
            { id: 'pose_d24', name: '跪趴抬臀夹紧', brief: '胸口贴紧枕面将臀部高高抬起，呈现极具冲击力的下陷弧度' },
        ],
    },
    {
        id: 'service_poses',
        label: '口舌足乳侍奉 (12款)',
        items: [
            { id: 'pose_s01', name: '仰视跪姿含纳', brief: '跪坐腿间抬眸直视对方反应，放慢节奏用唇肉反复裹吮' },
            { id: 'pose_s02', name: '倒悬深喉吞吐', brief: '仰躺床沿垂头承接，顺直喉道吞入更深并泛起晶莹水光' },
            { id: 'pose_s03', name: '丝袜足弓夹弄', brief: '隔着超薄黑丝以双足足心合拢上下滑擦，脚趾灵巧勾弄顶端' },
            { id: 'pose_s04', name: '赤足湿润足交', brief: '润湿细腻脚底贴合滑动，足弓微弯紧紧贴住柱身施压' },
            { id: 'pose_s05', name: '双乳合拢夹击', brief: '俯身用双臂收拢软肉完全包裹，配合低头轻舔溢出的顶端' },
            { id: 'pose_s06', name: '69互侍同步', brief: '彼此交叠同步以唇舌探索最私密处，在快感中呼吸渐乱' },
            { id: 'pose_s07', name: '颜面骑乘压制', brief: '跨坐脸颊上方以湿热花瓣轻磨唇鼻，掌控对方的呼吸节奏' },
            { id: 'pose_s08', name: '双指深入前戏', brief: '指腹轻勾前壁海绵体配合拇指轻揉阴蒂，提前带出清亮爱液' },
            { id: 'pose_s09', name: '大腿根素股夹磨', brief: '涂抹润露后并紧大腿根与花瓣外侧高速夹磨，欲进未进最勾人' },
            { id: 'pose_s10', name: '耳廓颈侧湿吻', brief: '沿耳垂、下颌与锁骨一路轻咬吮吸，激起细密鸡皮疙瘩' },
            { id: 'pose_s11', name: '乳尖交替吮舔', brief: '一侧以指腹轻捻一侧用湿热舌尖打转吸吮，左右交替加码' },
            { id: 'pose_s12', name: '掌心螺旋套弄', brief: '虎口紧扣配合湿滑指缝螺旋上下滑擦，随时可无缝切入寸止' },
        ],
    },
    {
        id: 'multi_drama',
        label: '三人与多人修罗场 (10款)',
        items: [
            { id: 'pose_m01', name: '双姝前后夹侍', brief: '一人正面伏怀亲吻侍奉，一人在侧细密舔舐耳颈与敏感处' },
            { id: 'pose_m02', name: '轮番上位争宠', brief: '两人在场暗自较劲，争相用更卖力的腰肢摆动争夺注意力' },
            { id: 'pose_m03', name: '并排跪趴同框', brief: '两名角色并肩跪伏床面，在交替切换与比较评价中羞耻升温' },
            { id: 'pose_m04', name: '上下叠合联动', brief: '上位者一面承欢一面低头与下方角色舌吻共享喘息' },
            { id: 'pose_m05', name: '同床暗度陈仓', brief: '旁侧尚有熟睡或未察觉之人，两人压紧呼吸极轻幅度偷欢' },
            { id: 'pose_m06', name: '场边被迫围观', brief: '一名角色在近处静静旁观或递送纸巾衣物，眼神满是嫉妒与燥热' },
            { id: 'pose_m07', name: '口手协同分工', brief: '一人专注唇舌含纳另一人细致爱抚与低语挑拨，双重感官轰炸' },
            { id: 'pose_m08', name: '门外脚步紧逼', brief: '门外传来熟人敲门询问，屋内两人边维持喘息克制边被迫应答' },
            { id: 'pose_m09', name: '接力清理余韵', brief: '一轮结束后由另一名在场角色接手清理痕迹并顺势接棒' },
            { id: 'pose_m10', name: '错位阶梯指令', brief: '上位角色发号施令指挥另一名从属角色服侍玩家，拉满食物链张力' },
        ],
    },
    {
        id: 'semi_bdsm',
        label: '半公开与特殊调教 (12款)',
        items: [
            { id: 'pose_b01', name: '长桌布下隐秘足撩', brief: '餐桌上方谈笑风生，桌布之下丝袜脚尖悄然滑上大腿内侧' },
            { id: 'pose_b02', name: '试衣间薄门贴靠', brief: '仅隔一层轻薄帘幕与外间人声，紧捂嘴巴完成无声深顶' },
            { id: 'pose_b03', name: '阳台夜风半裸扶栏', brief: '倚在夜色阳台栏杆前，微凉晚风与身后滚烫体温形成极致对比' },
            { id: 'pose_b04', name: '来电免提忍喘考验', brief: '通话接通期间故意加快顶撞或开启跳蛋，看她如何维持平稳语调' },
            { id: 'pose_b05', name: '落地窗前背光剪影', brief: '薄纱窗帘半掩，在俯瞰城市灯火的落地窗前紧贴玻璃承欢' },
            { id: 'pose_b06', name: '衣冠整齐拨裤直入', brief: '全套制服丝毫不脱，仅掀裙摆与拨偏内裤完成克制与放纵并存的结合' },
            { id: 'pose_b07', name: '倒数十秒禁声挑战', brief: '限定十秒内不许发出任何声音，否则重新归零加罚节奏' },
            { id: 'pose_b08', name: '反剪缚腕仰面任摆', brief: '双腕被丝带轻缚于身后无法遮挡身体，被迫全盘接受细致打量' },
            { id: 'pose_b09', name: '眼罩听声盲猜触碰', brief: '蒙上双眼仅凭呼吸、衣物摩擦与微凉道具声响颤抖等待落点' },
            { id: 'pose_b10', name: '书架死角压墙快攻', brief: '藏身安静书房高大书架夹角，随时提防脚步声却愈发湿热难耐' },
            { id: 'pose_b11', name: '镜前报数自我播报', brief: '要求角色直视镜中倒影，轻声说出此刻身体的真实感受与变化' },
            { id: 'pose_b12', name: '穿戴跳蛋日常散步', brief: '外出漫步或落座咖啡馆期间间歇开启低频脉冲，捕捉细微颤抖' },
        ],
    },
];

export const PEACH_LUCK_TASK_POOL = [
    '转身取物时衣摆或裙角被意外勾住，在贴近解开的一瞬呼吸彻底交错',
    '骤雨淋湿单薄外衣变得微透，被迫在狭小避雨处紧贴借温擦拭水珠',
    '高跟鞋鞋跟卡进缝隙重心失衡，整个人跌进怀里掌心恰好落在大腿曲线上',
    '贴身拉链或后背搭扣意外卡住，不得不红着脸背过身请对方凑近帮忙整理',
    '密闭电梯或昏暗走廊短暂停电晃动，本能抓紧衣袖时软肉毫无防备贴上胸膛',
    '外出临时小挑战：在无人角落悄悄藏起一条贴身内裤装进随身包里，真空走完下一段路',
    '外出临时小挑战：借俯身捡拾掉落物件的借口，在视线死角贴着耳畔说一句露骨私语',
    '换装隔间门锁松动被风推开半缝，衣衫半褪间恰好撞上彼此停滞的目光',
    '温热饮品不慎洒在领口或丝袜腿面，低头拿纸巾细细擦拭时指尖隔布蹭过敏感处',
    '狭窄车厢急刹令重心猛地倾倒，膝盖顺势分开跨坐到对方腿上近得听见心跳',
    '在图书馆或安静走廊的书架盲区被迫避让熟人，两人紧贴着彼此屏住呼吸贴面藏身',
    '运动后大汗淋漓帮着拉扯紧绷衣领透风，散开的微热体香瞬间勾起躁动',
];

export function rollRandomGadget(rng = Math.random) {
    const idx = Math.floor(rng() * X15_GADGETS.length) % X15_GADGETS.length;
    return X15_GADGETS[idx];
}

export function rollRandomPose(categoryId = 'all', rng = Math.random) {
    let pool = [];
    if (categoryId && categoryId !== 'all') {
        const cat = POSE_DECK_CATEGORIES.find(c => c.id === categoryId);
        pool = cat ? cat.items : [];
    } else {
        for (const cat of POSE_DECK_CATEGORIES) {
            pool.push(...cat.items);
        }
    }
    if (pool.length === 0) return null;
    const idx = Math.floor(rng() * pool.length) % pool.length;
    return pool[idx];
}

export function rollPeachLuckEvent(probabilityPct = 25, enableTaskPool = true, rng = Math.random) {
    const roll = Math.floor(rng() * 100) + 1;
    const hit = roll <= Math.max(10, Math.min(100, Number(probabilityPct) || 25));
    if (!hit) {
        return { hit: false, roll, seed: '' };
    }
    const seed = enableTaskPool
        ? PEACH_LUCK_TASK_POOL[Math.floor(rng() * PEACH_LUCK_TASK_POOL.length) % PEACH_LUCK_TASK_POOL.length]
        : '触发自然贴身巧合与心跳加速的桃色小意外';
    return { hit: true, roll, seed };
}

export function pushGadgetToMicro(gadgetId) {
    const item = X15_GADGETS.find(g => g.id === gadgetId);
    if (!item) return null;
    enqueueItemToMicro(item);
    return item;
}

export function pushPoseToMicro(poseId) {
    for (const cat of POSE_DECK_CATEGORIES) {
        const pose = cat.items.find(p => p.id === poseId);
        if (pose) {
            enqueuePoseToMicro(pose);
            return pose;
        }
    }
    return null;
}
