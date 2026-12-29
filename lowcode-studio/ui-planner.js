/* Front Kits Low-Code Studio - offline "design planner"
 * A deterministic stand-in for the LLM: reads the prompt, picks a topic + design system
 * and streams the exact same NDJSON op protocol, so generation / streaming works with no API key.
 */
"use strict";

const DC = require("./design-compiler");

/* ---------------- topic content packs ---------------- */

const PACKS = {
  saas: {
    style: "tech", page: { zh: "产品官网", en: "Product site" },
    zh: {
      brands: ["Lumina", "FlowPilot", "Nebula"],
      nav: { links: ["产品", "方案", "定价", "文档"], cta: "免费开始" },
      hero: { eyebrow: "AI 工作空间", title: "把复杂的协作，变简单", subtitle: "从灵感、任务到交付，一个画布串联团队的全部工作流，AI 随时补位。", primary: "免费开始", secondary: "观看演示", align: "center" },
      logos: "受到 2,000+ 成长型团队信赖",
      features: {
        title: "为现代团队打造的四项能力", subtitle: "少开会、少切换工具，把时间还给真正重要的工作。",
        items: [
          { icon: "⚡", title: "实时协作", desc: "多人同屏编辑，变更即时同步到每一位成员。" },
          { icon: "🧠", title: "AI 助手", desc: "自动整理会议纪要，生成方案初稿与待办清单。" },
          { icon: "🔗", title: "流程自动化", desc: "用可视化规则替代重复的手工操作，减少出错。" },
          { icon: "📊", title: "数据洞察", desc: "关键指标一屏看清，异常波动自动提醒负责人。" }
        ]
      },
      showcase: { title: "一块画布，看清项目全貌", subtitle: "任务、文档与进度自然连接，随时知道下一步该做什么。", bullets: ["拖拽即可调整计划", "自动汇总进度", "一键同步给干系人"] },
      stats: [{ value: "99.9%", label: "服务可用性" }, { value: "12k+", label: "团队正在使用" }, { value: "4.9", label: "用户评分" }, { value: "3.2x", label: "交付效率提升" }],
      pricing: {
        title: "简单透明的价格", subtitle: "按团队规模灵活升级，随时可以取消。",
        plans: [
          { name: "入门版", price: "¥0", period: "/月", desc: "个人与小项目", features: ["3 个项目", "基础组件库", "社区支持"], cta: "免费开始" },
          { name: "专业版", price: "¥99", period: "/月", desc: "成长型团队", features: ["无限项目", "高级组件库", "多语言导出", "优先支持"], cta: "开始试用", featured: true },
          { name: "企业版", price: "定制", period: "", desc: "安全与合规", features: ["私有化部署", "SSO 单点登录", "专属客户成功"], cta: "联系销售" }
        ]
      },
      testimonials: {
        title: "他们这样评价我们",
        items: [
          { quote: "从想法到可交付只用了十分钟，团队第一次觉得设计与开发没有时差。", name: "林夏", role: "产品负责人 · 云图" },
          { quote: "画布上每一笔都看得见，评审时再也不用猜 AI 到底改了什么。", name: "Marcus Lee", role: "设计总监 · Vertex" },
          { quote: "多语言导出开箱即用，海外站点的上线时间缩短了一半。", name: "周予", role: "增长负责人 · Nimbus" }
        ]
      },
      faq: {
        title: "常见问题",
        items: [
          { q: "可以导出成代码吗？", a: "可以，支持 HTML、Vue、React、Svelte、Tailwind 与多语言词典。" },
          { q: "生成后还能继续编辑吗？", a: "能。落笔结束后每个元素都可以拖拽、改样式、改文案，Ctrl+Z 可整体撤销。" },
          { q: "数据安全怎么保障？", a: "支持私有化部署与 SSO 单点登录，数据全程加密传输。" }
        ]
      },
      cta: { title: "准备好开始了吗？", subtitle: "免费注册，三分钟完成你的第一个项目。", primary: "立即开始", secondary: "预约演示" },
      footer: { tagline: "把想法变成可交付的产品，从一张画布开始。", links: ["产品", "方案", "定价", "文档"] }
    },
    en: {
      brands: ["Lumina", "FlowPilot", "Nebula"],
      nav: { links: ["Product", "Solutions", "Pricing", "Docs"], cta: "Start free" },
      hero: { eyebrow: "AI WORKSPACE", title: "Make complex teamwork feel simple", subtitle: "From first idea to final delivery, one canvas connects the whole workflow — with AI in every step.", primary: "Start free", secondary: "Watch demo", align: "center" },
      logos: "Trusted by 2,000+ growing teams",
      features: {
        title: "Four capabilities built for modern teams", subtitle: "Fewer meetings, fewer tabs — more time for the work that matters.",
        items: [
          { icon: "⚡", title: "Live collaboration", desc: "Edit together in real time and sync changes instantly." },
          { icon: "🧠", title: "AI assistant", desc: "Summarize meetings, draft plans and turn notes into tasks." },
          { icon: "🔗", title: "Automations", desc: "Replace repetitive manual steps with visual rules." },
          { icon: "📊", title: "Insights", desc: "See key metrics at a glance and get alerted on anomalies." }
        ]
      },
      showcase: { title: "One canvas, the whole picture", subtitle: "Tasks, docs and progress stay connected so you always know what is next.", bullets: ["Drag to reshape plans", "Progress rolls up automatically", "Share with stakeholders in one click"] },
      stats: [{ value: "99.9%", label: "Uptime" }, { value: "12k+", label: "Teams onboard" }, { value: "4.9", label: "Average rating" }, { value: "3.2x", label: "Faster delivery" }],
      pricing: {
        title: "Simple, transparent pricing", subtitle: "Scale as your team grows — cancel anytime.",
        plans: [
          { name: "Starter", price: "$0", period: "/mo", desc: "For personal projects", features: ["3 projects", "Core components", "Community support"], cta: "Start free" },
          { name: "Pro", price: "$29", period: "/mo", desc: "For growing teams", features: ["Unlimited projects", "Advanced library", "Multi-language export", "Priority support"], cta: "Start trial", featured: true },
          { name: "Enterprise", price: "Custom", period: "", desc: "Security & compliance", features: ["Private deployment", "SSO & audit log", "Dedicated manager"], cta: "Contact sales" }
        ]
      },
      testimonials: {
        title: "What teams say",
        items: [
          { quote: "From idea to a shippable page in ten minutes — design and engineering finally speak the same language.", name: "Maya Chen", role: "Head of Product · Northwind" },
          { quote: "You can watch every element being drawn. No more guessing what the AI changed during reviews.", name: "Marcus Lee", role: "Design Director · Vertex" },
          { quote: "Multi-language export worked out of the box — our global launch shipped twice as fast.", name: "Jonas Weber", role: "Growth Lead · Nimbus" }
        ]
      },
      faq: {
        title: "Frequently asked questions",
        items: [
          { q: "Can I export real code?", a: "Yes — HTML, Vue, React, Svelte, Tailwind and multi-language dictionaries." },
          { q: "Can I keep editing after generation?", a: "Absolutely. Every element stays draggable and editable, and Ctrl+Z undoes the whole draw." },
          { q: "How is my data protected?", a: "Private deployment, SSO and end-to-end encryption are available on Enterprise." }
        ]
      },
      cta: { title: "Ready to get started?", subtitle: "Create a free account and ship your first page in three minutes.", primary: "Start free", secondary: "Book a demo" },
      footer: { tagline: "Turn ideas into shippable products, starting from one canvas.", links: ["Product", "Solutions", "Pricing", "Docs"] }
    }
  },

  food: {
    style: "warm", page: { zh: "官网", en: "Website" },
    zh: {
      brands: ["暖屿咖啡", "拾光咖啡", "山茶烘焙"],
      nav: { links: ["菜单", "烘焙工坊", "订阅", "关于"], cta: "预约到店" },
      hero: { eyebrow: "手冲 · 精品咖啡", title: "一杯手冲，慢下来的一刻", subtitle: "每日新鲜烘焙的单一产地豆子，由咖啡师为你现点现冲。", primary: "查看菜单", secondary: "预约到店", align: "center" },
      features: {
        title: "为什么喜欢这里", subtitle: "从豆子到杯子，每一步都认真对待。",
        items: [
          { icon: "☕", title: "单一产地豆", desc: "每季精选三支产地豆，小批量新鲜烘焙。" },
          { icon: "🥐", title: "现烤烘焙", desc: "清晨五点开炉，可颂与司康每日限量。" },
          { icon: "🌿", title: "安静空间", desc: "原木与绿植的角落，适合阅读与办公。" },
          { icon: "🎁", title: "咖啡订阅", desc: "每月把当季新豆寄到你家门口。" }
        ]
      },
      showcase: { title: "店里的日常", subtitle: "阳光、木桌与咖啡香，构成一天里最放松的半小时。", bullets: ["手冲吧台", "每日现烤", "宠物友好"] },
      testimonials: {
        title: "客人们说",
        items: [
          { quote: "环境安静，手冲稳定，是我写稿时的固定座位。", name: "陈女士", role: "常客" },
          { quote: "豆单每周都不一样，总能喝到惊喜。", name: "阿哲", role: "咖啡爱好者" }
        ]
      },
      contact: { title: "预约到店", subtitle: "留下联系方式，我们会为你保留靠窗的位置。", fields: ["你的名字", "电话或邮箱", "到店时间与人数"], cta: "提交预约" },
      cta: { title: "明天早上，来喝一杯？", subtitle: "营业时间 08:00 – 21:00，周末供应早午餐。", primary: "查看菜单", secondary: "导航到店" },
      footer: { tagline: "用手冲的方式，认真对待每一支豆子。", links: ["菜单", "烘焙工坊", "订阅", "联系我们"] }
    },
    en: {
      brands: ["Ember & Oak", "Slow Pour", "Moss Bakery"],
      nav: { links: ["Menu", "Roastery", "Subscription", "About"], cta: "Book a table" },
      hero: { eyebrow: "POUR-OVER · SPECIALTY COFFEE", title: "A slow pour. A slower morning.", subtitle: "Single-origin beans roasted fresh every day, brewed to order by our baristas.", primary: "See the menu", secondary: "Book a table", align: "center" },
      features: {
        title: "Why people come back", subtitle: "We care about every step, from green bean to cup.",
        items: [
          { icon: "☕", title: "Single origin", desc: "Three rotating origins, roasted in small batches." },
          { icon: "🥐", title: "Baked at dawn", desc: "Croissants and scones out of the oven at 5am." },
          { icon: "🌿", title: "Calm space", desc: "Warm wood and greenery — made for reading and slow work." },
          { icon: "🎁", title: "Bean subscription", desc: "This season's beans delivered to your door." }
        ]
      },
      showcase: { title: "A day at the shop", subtitle: "Sunlight, wooden tables and the smell of coffee — the most relaxing half hour of the day.", bullets: ["Pour-over bar", "Daily bakes", "Pet friendly"] },
      testimonials: {
        title: "What guests say",
        items: [
          { quote: "Quiet, consistent pour-over, and my regular seat by the window.", name: "Claire M.", role: "Regular" },
          { quote: "The bean list changes weekly and it is always a pleasant surprise.", name: "Jason T.", role: "Coffee lover" }
        ]
      },
      contact: { title: "Reserve a table", subtitle: "Leave your details and we will hold a window seat for you.", fields: ["Your name", "Phone or email", "Time and party size"], cta: "Request booking" },
      cta: { title: "Come by tomorrow morning?", subtitle: "Open 08:00 – 21:00, brunch served on weekends.", primary: "See the menu", secondary: "Get directions" },
      footer: { tagline: "Pour-over craft, one bean at a time.", links: ["Menu", "Roastery", "Subscription", "Contact"] }
    }
  },

  fitness: {
    style: "fresh", page: { zh: "官网", en: "Website" },
    zh: {
      brands: ["脉动健身", "燃力运动", "Atlas 健身"],
      nav: { links: ["课程", "教练", "价格", "场馆"], cta: "领取体验课" },
      hero: { eyebrow: "城市运动空间", title: "每一次训练，都有迹可循", subtitle: "专业教练、小班课程与智能体测，帮你在 12 周内看到真实变化。", primary: "领取体验课", secondary: "查看课程", align: "center" },
      features: {
        title: "让坚持变得容易", subtitle: "训练、体测与饮食建议，都在一个计划里。",
        items: [
          { icon: "🏋️", title: "小班私教", desc: "六人小班，教练逐个纠正动作细节。" },
          { icon: "📈", title: "智能体测", desc: "每月一次体测，数据记录每次进步。" },
          { icon: "🧘", title: "多样课程", desc: "力量、瑜伽、普拉提、搏击，随时约课。" },
          { icon: "🥗", title: "营养建议", desc: "教练一对一定制饮食方案，不用挨饿。" }
        ]
      },
      stats: [{ value: "12 周", label: "平均体态改善周期" }, { value: "3,500+", label: "活跃会员" }, { value: "40+", label: "每周课程" }, { value: "98%", label: "续课满意度" }],
      pricing: {
        title: "选择适合你的计划", subtitle: "所有计划都包含体测与教练点评。",
        plans: [
          { name: "单次体验", price: "¥99", period: "/次", desc: "第一次来试试", features: ["1 次小班课", "体测一次", "教练点评"], cta: "立即预约" },
          { name: "月卡", price: "¥699", period: "/月", desc: "养成运动习惯", features: ["不限次团课", "2 次私教", "智能体测"], cta: "成为会员", featured: true },
          { name: "私教季卡", price: "¥5,999", period: "/季", desc: "系统改变体态", features: ["24 节私教", "定制计划", "营养跟踪"], cta: "咨询教练" }
        ]
      },
      testimonials: {
        title: "会员的变化",
        items: [
          { quote: "跟着计划练了 12 周，体脂从 26% 降到 19%，第一次觉得坚持不难。", name: "小柯", role: "会员 · 3 个月" },
          { quote: "小班课氛围很好，教练会记住每个人的旧伤。", name: "郑女士", role: "会员 · 半年" }
        ]
      },
      faq: {
        title: "常见问题",
        items: [
          { q: "零基础可以来吗？", a: "可以。第一次会先做体测与体态评估，再由教练安排入门课程。" },
          { q: "需要自己带装备吗？", a: "运动鞋和换洗衣物即可，毛巾、护具与储物柜我们都有提供。" },
          { q: "课程可以改期吗？", a: "开课前 4 小时可在小程序里免费改期或转赠给朋友。" }
        ]
      },
      cta: { title: "从一节体验课开始", subtitle: "本周预约，赠送价值 ¥299 的体测与体态评估。", primary: "领取体验课", secondary: "咨询课程顾问" },
      footer: { tagline: "让运动成为生活的一部分。", links: ["课程", "教练团队", "价格", "联系我们"] }
    },
    en: {
      brands: ["Pulse Gym", "Kinetic", "Atlas Fitness"],
      nav: { links: ["Classes", "Coaches", "Pricing", "Studio"], cta: "Try a class" },
      hero: { eyebrow: "URBAN TRAINING SPACE", title: "Every workout, measured", subtitle: "Certified coaches, small-group classes and smart body scans help you see real change in 12 weeks.", primary: "Try a class", secondary: "View classes", align: "center" },
      features: {
        title: "Built to keep you going", subtitle: "Training, body scans and nutrition — all in one plan.",
        items: [
          { icon: "🏋️", title: "Small-group coaching", desc: "Six people per class so every rep gets corrected." },
          { icon: "📈", title: "Smart body scans", desc: "Monthly scans track every bit of progress." },
          { icon: "🧘", title: "Variety", desc: "Strength, yoga, pilates and boxing — book anytime." },
          { icon: "🥗", title: "Nutrition plans", desc: "One-on-one plans that never leave you hungry." }
        ]
      },
      stats: [{ value: "12 wks", label: "Average transformation" }, { value: "3,500+", label: "Active members" }, { value: "40+", label: "Weekly classes" }, { value: "98%", label: "Renewal satisfaction" }],
      pricing: {
        title: "Pick your plan", subtitle: "Every plan includes a body scan and coach review.",
        plans: [
          { name: "Trial class", price: "$19", period: "/class", desc: "First time here", features: ["1 group class", "Body scan", "Coach feedback"], cta: "Book now" },
          { name: "Monthly", price: "$89", period: "/mo", desc: "Build the habit", features: ["Unlimited classes", "2 PT sessions", "Smart body scans"], cta: "Become a member", featured: true },
          { name: "PT quarter", price: "$690", period: "/qtr", desc: "Change your posture", features: ["24 PT sessions", "Custom plan", "Nutrition tracking"], cta: "Talk to a coach" }
        ]
      },
      testimonials: {
        title: "Member stories",
        items: [
          { quote: "Twelve weeks on the plan and my body fat dropped from 26% to 19%. Consistency finally felt easy.", name: "Kexi", role: "Member · 3 months" },
          { quote: "The small-group energy is great, and coaches remember every old injury.", name: "Dana Zheng", role: "Member · 6 months" }
        ]
      },
      faq: {
        title: "Frequently asked questions",
        items: [
          { q: "Can I join as a complete beginner?", a: "Yes. Your first visit starts with a body scan and a beginner-friendly class." },
          { q: "What should I bring?", a: "Training shoes and a change of clothes. Towels, gear and lockers are on us." },
          { q: "Can I reschedule?", a: "Free changes up to 4 hours before class in the app." }
        ]
      },
      cta: { title: "Start with one class", subtitle: "Book this week and get a $45 body scan and posture review free.", primary: "Try a class", secondary: "Talk to a coach" },
      footer: { tagline: "Make movement part of everyday life.", links: ["Classes", "Coaches", "Pricing", "Contact"] }
    }
  },

  portfolio: {
    style: "minimal", page: { zh: "作品集", en: "Portfolio" },
    zh: {
      brands: ["林间设计", "Studio Mo", "陈默设计"],
      nav: { links: ["作品", "服务", "关于", "联系"], cta: "预约沟通" },
      hero: { eyebrow: "独立设计师 · 品牌与数字体验", title: "用克制的设计，解决真实的问题", subtitle: "为科技与生活方式品牌提供品牌识别、官网与产品界面设计。", primary: "查看作品", secondary: "联系我", align: "left" },
      features: {
        title: "我能帮你做什么", subtitle: "从策略到落地，一个设计师对结果负责。",
        items: [
          { icon: "🎨", title: "品牌识别", desc: "标志、字体、色彩与完整的视觉规范。" },
          { icon: "💻", title: "官网与落地页", desc: "兼顾表达与转化的高完成度界面。" },
          { icon: "🧩", title: "设计系统", desc: "让团队协作与后续迭代更高效。" },
          { icon: "📱", title: "产品界面", desc: "从用户流程到高保真原型与交付。" }
        ]
      },
      showcase: { title: "精选项目：Nova 品牌升级", subtitle: "从零搭建视觉系统，让一个技术品牌变得有温度。", bullets: ["品牌识别", "官网设计", "设计系统"] },
      stats: [{ value: "8 年", label: "设计经验" }, { value: "60+", label: "完成项目" }, { value: "12", label: "覆盖行业" }, { value: "4.9", label: "客户评分" }],
      testimonials: {
        title: "客户怎么说",
        items: [
          { quote: "他交出的不只是设计稿，而是一套团队能长期使用的语言。", name: "王先生", role: "创始人 · Nova" },
          { quote: "官网改版后，询盘转化率提升了 40%。", name: "李女士", role: "市场负责人 · Moss" }
        ]
      },
      cta: { title: "下一个项目，也许就是你的", subtitle: "本季度还有两个档期，欢迎聊聊你的想法。", primary: "预约沟通", secondary: "下载作品集" },
      contact: { title: "一起做点有意思的事", subtitle: "通常 24 小时内回复，附上项目背景会更高效。", fields: ["你的名字", "邮箱", "项目背景与时间"], cta: "发送咨询" },
      footer: { tagline: "品牌与数字体验设计工作室。", links: ["作品", "服务", "关于", "联系"] }
    },
    en: {
      brands: ["Lin Studio", "Studio Mo", "Chen Mo Design"],
      nav: { links: ["Work", "Services", "About", "Contact"], cta: "Book a call" },
      hero: { eyebrow: "INDEPENDENT DESIGNER · BRAND & DIGITAL", title: "Restrained design for real problems", subtitle: "Brand identities, websites and product interfaces for technology and lifestyle companies.", primary: "View work", secondary: "Get in touch", align: "left" },
      features: {
        title: "What I can help with", subtitle: "From strategy to delivery — one designer accountable for the outcome.",
        items: [
          { icon: "🎨", title: "Brand identity", desc: "Logo, type, color and a complete visual system." },
          { icon: "💻", title: "Websites & landing pages", desc: "High-craft interfaces that express and convert." },
          { icon: "🧩", title: "Design systems", desc: "Help teams collaborate and iterate faster." },
          { icon: "📱", title: "Product UI", desc: "From user flows to high-fidelity prototypes." }
        ]
      },
      showcase: { title: "Featured: Nova rebrand", subtitle: "A visual system built from scratch that gave a technical brand warmth.", bullets: ["Identity", "Website", "Design system"] },
      stats: [{ value: "8 yrs", label: "Experience" }, { value: "60+", label: "Projects shipped" }, { value: "12", label: "Industries" }, { value: "4.9", label: "Client rating" }],
      testimonials: {
        title: "What clients say",
        items: [
          { quote: "He delivered more than mockups — a design language the team still uses every day.", name: "David Wang", role: "Founder · Nova" },
          { quote: "After the website redesign, inbound leads grew 40%.", name: "Lena Li", role: "Marketing Lead · Moss" }
        ]
      },
      cta: { title: "Maybe the next project is yours", subtitle: "Two slots open this quarter — tell me what you are building.", primary: "Book a call", secondary: "Download portfolio" },
      contact: { title: "Let's make something good", subtitle: "I usually reply within 24 hours — a little context helps.", fields: ["Your name", "Email", "Project background & timeline"], cta: "Send inquiry" },
      footer: { tagline: "Brand and digital experience studio.", links: ["Work", "Services", "About", "Contact"] }
    }
  },

  travel: {
    style: "fresh", page: { zh: "官网", en: "Website" },
    zh: {
      brands: ["栖野旅行", "远山民宿", "慢旅"],
      nav: { links: ["目的地", "民宿", "定制行程", "关于"], cta: "定制行程" },
      hero: { eyebrow: "小众目的地 · 深度体验", title: "去一个安静的地方，住进风景里", subtitle: "精选山野与海边的小众民宿，一站式安排住宿、路线与在地体验。", primary: "探索目的地", secondary: "定制行程", align: "center" },
      features: {
        title: "把假期交给我们安排", subtitle: "从落地到返程，每个细节都提前想好。",
        items: [
          { icon: "🏡", title: "严选民宿", desc: "每间房源实地探访，只推荐住得舒服的地方。" },
          { icon: "🗺️", title: "在地路线", desc: "由当地人设计的徒步与漫游路线。" },
          { icon: "🍲", title: "风物体验", desc: "采摘、手作与地方风味的餐桌。" },
          { icon: "🚗", title: "省心接送", desc: "机场与车站接送，全程中文管家。" }
        ]
      },
      showcase: { title: "在云雾里醒来的早晨", subtitle: "落地窗、山景浴缸与一顿慢早餐，把节奏交还给假期。", bullets: ["山野民宿", "徒步路线", "在地餐桌"] },
      stats: [{ value: "120+", label: "精选房源" }, { value: "38", label: "目的地" }, { value: "4.9", label: "住客评分" }, { value: "92%", label: "复购与推荐" }],
      testimonials: {
        title: "住客的假期",
        items: [
          { quote: "管家把路线安排得很松弛，三天像过了一周。", name: "林小姐", role: "住客 · 莫干山" },
          { quote: "民宿比照片还好，早餐是现做的本地食材。", name: "赵先生", role: "住客 · 大理" }
        ]
      },
      cta: { title: "这个季节，去哪儿住几天？", subtitle: "告诉我们你的假期天数与偏好，24 小时内给出方案。", primary: "定制行程", secondary: "查看目的地" },
      footer: { tagline: "慢一点，住进风景里。", links: ["目的地", "民宿", "定制行程", "关于我们"] }
    },
    en: {
      brands: ["Wildstay", "Farhill", "Slow Trip"],
      nav: { links: ["Destinations", "Stays", "Custom trips", "About"], cta: "Plan a trip" },
      hero: { eyebrow: "HIDDEN PLACES · SLOW TRAVEL", title: "Stay somewhere quiet, wake up in the view", subtitle: "Hand-picked mountain and coastal stays, with routes, transfers and local experiences arranged end to end.", primary: "Explore stays", secondary: "Plan a trip", align: "center" },
      features: {
        title: "Leave the planning to us", subtitle: "Every detail thought through, from landing to home.",
        items: [
          { icon: "🏡", title: "Vetted stays", desc: "Every home visited in person before it is listed." },
          { icon: "🗺️", title: "Local routes", desc: "Hiking and wandering routes designed by locals." },
          { icon: "🍲", title: "Farm tables", desc: "Picking, crafts and meals from the region." },
          { icon: "🚗", title: "Easy transfers", desc: "Airport and station pickups with a local host." }
        ]
      },
      showcase: { title: "Mornings above the clouds", subtitle: "Floor-to-ceiling windows, a mountain view bath and a slow breakfast.", bullets: ["Mountain stays", "Trail routes", "Farm tables"] },
      stats: [{ value: "120+", label: "Curated stays" }, { value: "38", label: "Destinations" }, { value: "4.9", label: "Guest rating" }, { value: "92%", label: "Return & refer" }],
      testimonials: {
        title: "Guest stories",
        items: [
          { quote: "The route was so unhurried that three days felt like a week.", name: "Lin", role: "Guest · Moganshan" },
          { quote: "The stay was better than the photos, and breakfast was local and fresh.", name: "Zhao", role: "Guest · Dali" }
        ]
      },
      cta: { title: "Where will you stay this season?", subtitle: "Tell us your dates and pace, and we will send a plan within 24 hours.", primary: "Plan a trip", secondary: "Explore stays" },
      footer: { tagline: "Slow down. Stay inside the view.", links: ["Destinations", "Stays", "Custom trips", "About"] }
    }
  },

  ecommerce: {
    style: "playful", page: { zh: "商城", en: "Store" },
    zh: {
      brands: ["日常研究所", "柚子杂货", "Mori 生活"],
      nav: { links: ["全部商品", "新季上架", "关于", "售后"], cta: "立即选购" },
      hero: { eyebrow: "新季上架", title: "把日常用得到的好东西，做得更好看", subtitle: "家居、香氛与收纳，小批量原创设计，满 ¥199 顺丰包邮。", primary: "立即选购", secondary: "查看新季", align: "center" },
      features: {
        title: "买得放心，用得久", subtitle: "从材质到包装，我们都替你想过。",
        items: [
          { icon: "🚚", title: "满额包邮", desc: "满 ¥199 顺丰包邮，48 小时内发货。" },
          { icon: "↩️", title: "无忧退换", desc: "7 天无理由退换，运费由我们承担。" },
          { icon: "🧵", title: "原创设计", desc: "小批量生产，坚持用得住的好材料。" },
          { icon: "🎁", title: "礼盒包装", desc: "免费礼品包装，附赠手写卡片。" }
        ]
      },
      showcase: { title: "新季主角：晨间收纳系列", subtitle: "让洗漱台与书桌回归秩序的六件小物。", bullets: ["原创设计", "环保材质", "小批量"] },
      stats: [{ value: "28 万+", label: "累计用户" }, { value: "4.9", label: "平均评分" }, { value: "48h", label: "极速发货" }, { value: "97%", label: "好评率" }],
      testimonials: {
        title: "买家秀",
        items: [
          { quote: "包装很有心意，东西比图片更有质感。", name: "小满", role: "买家" },
          { quote: "回购第三次了，收纳系列真的很耐用。", name: "张先生", role: "买家" }
        ]
      },
      faq: {
        title: "购物常见问题",
        items: [
          { q: "多久能发货？", a: "现货 48 小时内发出，预售商品会在详情页标注发货时间。" },
          { q: "支持退换吗？", a: "支持 7 天无理由退换，退货运费由我们承担。" },
          { q: "可以开发票吗？", a: "可以，下单备注抬头与税号，随包裹寄出或发送电子发票。" }
        ]
      },
      cta: { title: "新客首单立减 ¥30", subtitle: "订阅新品通知，第一时间收到限定折扣。", primary: "领取优惠券", secondary: "逛逛热销" },
      footer: { tagline: "认真做日常用得到的好东西。", links: ["全部商品", "新季上架", "关于我们", "售后"] }
    },
    en: {
      brands: ["Daily Lab", "Yuzu Goods", "Mori Living"],
      nav: { links: ["Shop all", "New in", "About", "Support"], cta: "Shop now" },
      hero: { eyebrow: "NEW SEASON", title: "Everyday things, made worth keeping", subtitle: "Home, fragrance and storage pieces in small-batch original designs. Free shipping over $60.", primary: "Shop now", secondary: "See new in", align: "center" },
      features: {
        title: "Buy with confidence", subtitle: "We sweat the materials, the packaging and the details.",
        items: [
          { icon: "🚚", title: "Free shipping", desc: "Free over $60, dispatched within 48 hours." },
          { icon: "↩️", title: "Easy returns", desc: "30-day returns, we cover the label." },
          { icon: "🧵", title: "Original design", desc: "Small batches, materials built to last." },
          { icon: "🎁", title: "Gift ready", desc: "Free gift wrap with a handwritten note." }
        ]
      },
      showcase: { title: "New in: morning storage", subtitle: "Six small objects that bring the bathroom shelf and desk back to order.", bullets: ["Original design", "Recycled materials", "Small batch"] },
      stats: [{ value: "280k+", label: "Customers" }, { value: "4.9", label: "Average rating" }, { value: "48h", label: "Dispatch" }, { value: "97%", label: "Positive reviews" }],
      testimonials: {
        title: "From our customers",
        items: [
          { quote: "Lovely packaging and the pieces feel even better than the photos.", name: "Mia", role: "Customer" },
          { quote: "Third order already — the storage line really lasts.", name: "Jason Zhang", role: "Customer" }
        ]
      },
      faq: {
        title: "Shopping FAQs",
        items: [
          { q: "When will my order ship?", a: "In-stock items leave within 48 hours; pre-orders show the date on the product page." },
          { q: "Can I return an item?", a: "Yes, 30-day returns are free — we pay the return label." },
          { q: "Do you offer gift receipts?", a: "Yes, add a note at checkout and we will include a gift receipt." }
        ]
      },
      cta: { title: "$10 off your first order", subtitle: "Get early access to new drops and limited offers.", primary: "Get my coupon", secondary: "Browse bestsellers" },
      footer: { tagline: "Everyday goods, made properly.", links: ["Shop all", "New in", "About", "Support"] }
    }
  },

  generic: {
    style: "minimal", page: { zh: "官网", en: "Website" },
    zh: {
      brands: ["澄明", "Standwell", "和光"],
      nav: { links: ["产品", "优势", "案例", "联系"], cta: "立即咨询" },
      hero: { eyebrow: "品牌官网", title: "认真做一件事，并把它做到最好", subtitle: "我们专注于为用户提供值得信赖的产品与服务，让每一次选择都更简单。", primary: "了解详情", secondary: "联系我们", align: "center" },
      features: {
        title: "我们坚持的四件事", subtitle: "把简单留给用户，把复杂留给自己。",
        items: [
          { icon: "✦", title: "用心打磨", desc: "每一个细节都经过反复推敲与验证。" },
          { icon: "🤝", title: "值得信赖", desc: "用透明的流程与标准赢得长期信任。" },
          { icon: "💬", title: "贴心服务", desc: "从咨询到售后，全程有人及时回应。" },
          { icon: "📈", title: "持续创新", desc: "不断迭代，跟上你每一个阶段的变化。" }
        ]
      },
      showcase: { title: "看看我们在做什么", subtitle: "用一段话说清你的核心价值，比任何修辞都更打动人。", bullets: ["清晰的价值主张", "可信的细节", "明确的下一步"] },
      stats: [{ value: "10+", label: "年行业经验" }, { value: "5,000+", label: "服务客户" }, { value: "98%", label: "客户满意度" }, { value: "24h", label: "响应时间" }],
      testimonials: {
        title: "客户的评价",
        items: [
          { quote: "合作过程比想象中顺畅，结果也超出了预期。", name: "陈先生", role: "合作客户" },
          { quote: "他们真的会站在用户角度想问题，细节让人放心。", name: "刘女士", role: "合作客户" }
        ]
      },
      faq: {
        title: "常见问题",
        items: [
          { q: "你们提供哪些服务？", a: "从前期咨询、方案设计到落地执行，我们提供完整的一站式服务。" },
          { q: "如何开始合作？", a: "留下你的需求与联系方式，我们会在 24 小时内与你沟通方案。" },
          { q: "多久能完成？", a: "视项目范围而定，通常简单项目 2–4 周交付，复杂项目会分阶段推进。" }
        ]
      },
      cta: { title: "准备好了吗？", subtitle: "留下你的需求，我们会尽快与你联系。", primary: "立即咨询", secondary: "查看案例" },
      footer: { tagline: "认真做事，值得托付。", links: ["产品", "优势", "案例", "联系"] }
    },
    en: {
      brands: ["Clarity", "Standwell", "Halcyon"],
      nav: { links: ["Product", "Why us", "Cases", "Contact"], cta: "Get in touch" },
      hero: { eyebrow: "OFFICIAL SITE", title: "Do one thing well, and do it properly", subtitle: "We build trustworthy products and services that make every choice simpler for the people we serve.", primary: "Learn more", secondary: "Contact us", align: "center" },
      features: {
        title: "Four things we stand for", subtitle: "We keep things simple for you and handle the complexity ourselves.",
        items: [
          { icon: "✦", title: "Crafted", desc: "Every detail is tested and refined before it ships." },
          { icon: "🤝", title: "Trustworthy", desc: "Transparent process and standards earn long-term trust." },
          { icon: "💬", title: "Responsive", desc: "Real people answer, from first question to aftercare." },
          { icon: "📈", title: "Always improving", desc: "We keep iterating as your needs change." }
        ]
      },
      showcase: { title: "See what we do", subtitle: "One clear paragraph about your value beats any amount of decoration.", bullets: ["Clear value proposition", "Credible details", "An obvious next step"] },
      stats: [{ value: "10+", label: "Years in business" }, { value: "5,000+", label: "Clients served" }, { value: "98%", label: "Satisfaction" }, { value: "24h", label: "Response time" }],
      testimonials: {
        title: "What clients say",
        items: [
          { quote: "The process was smoother than expected and the result beat our brief.", name: "Daniel Chen", role: "Client" },
          { quote: "They genuinely think from the user's side — the details are reassuring.", name: "Lucy Liu", role: "Client" }
        ]
      },
      faq: {
        title: "Frequently asked questions",
        items: [
          { q: "What services do you offer?", a: "Everything from early consulting and design to hands-on delivery." },
          { q: "How do we start?", a: "Leave your requirements and contact — we reply within 24 hours with a plan." },
          { q: "How long does it take?", a: "Simple projects take 2–4 weeks; larger ones are delivered in phases." }
        ]
      },
      cta: { title: "Ready when you are", subtitle: "Tell us what you need and we will get back to you shortly.", primary: "Get in touch", secondary: "See cases" },
      footer: { tagline: "Doing things properly, so you can rely on us.", links: ["Product", "Why us", "Cases", "Contact"] }
    }
  }
};
const TOPIC_RULES = [
  ["food", /咖啡|茶饮|奶茶|烘焙|面包|蛋糕|餐厅|美食|火锅|甜品|brunch|coffee|bakery|restaurant|cafe|food|pizza/i],
  ["fitness", /健身|瑜伽|普拉提|运动|马拉松|拳击|私教|fitness|gym|yoga|pilates|workout|training/i],
  ["travel", /旅行|旅游|民宿|酒店|度假|目的地|路线|travel|hotel|resort|stay|trip|airbnb/i],
  ["portfolio", /作品集|个人主页|个人网站|简历|摄影作品|摄影师|插画|画师|设计师主页|portfolio|resume|illustrator|photographer/i],
  ["ecommerce", /电商|商城|商店|购物|商品|下单|零售|杂货|shop|store|ecommerce|e-commerce|product page|checkout/i],
  ["saas", /saas|软件|平台|工具|系统|ai|智能|助手|协作|效率|工作流|app|dashboard|后台|管理|cloud|数据|api|studio/i]
];

function detectTopic(prompt) {
  for (const [id, re] of TOPIC_RULES) if (re.test(prompt)) return id;
  return "generic";
}

function detectLang(prompt) {
  const cjk = (String(prompt).match(/[\u4e00-\u9fff]/g) || []).length;
  return cjk >= 2 ? "zh" : "en";
}

/* ---------------- seeded randomness: the same brief always paints the same picture ---------------- */

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngFrom(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
function chance(rnd, p) { return rnd() < p; }

/* ---------------- art direction: prompt → kind + palette (+ typography / composition) ---------------- */

const KIND_LABELS = {
  landing: { zh: "落地页", en: "Landing" },
  poster: { zh: "海报", en: "Poster" },
  app: { zh: "App 界面", en: "App UI" },
  dashboard: { zh: "数据面板", en: "Dashboard" },
  menu: { zh: "菜单", en: "Menu" },
  editorial: { zh: "专栏排版", en: "Editorial" },
  brand: { zh: "品牌规范", en: "Brand Kit" }
};
const KINDS = Object.keys(KIND_LABELS);

function detectKind(prompt) {
  const p = String(prompt || "");
  if (/海报|poster|flyer|宣传图|宣传单|邀请函|请柬|封面|banner/i.test(p)) return "poster";
  if (/菜单|价目|酒单|price list|\bmenu\b/i.test(p)) return "menu";
  if (/设计规范|品牌规范|视觉规范|vi\s*手册|design system|brand guideline|style guide|品牌手册/i.test(p)) return "brand";
  if (/仪表盘|后台|看板|数据面板|dashboard|analytics|管理台|控制台/i.test(p)) return "dashboard";
  const looksLikeApp = /\bapp\b|应用界面|app\s*界面|移动端|手机界面|手机端|小程序|移动应用|ios|android|mobile\s*ui|app\s*ui/i.test(p);
  if (/官网|网站|落地页|首页|landing|website|web\s*page|主页|homepage/i.test(p)) return looksLikeApp && /界面|\bui\b|screen|app/i.test(p) && !/官网|网站|landing|website/i.test(p) ? "app" : "landing";
  if (looksLikeApp) return "app";
  if (/杂志|专栏|特刊|newsletter|博客|文章页|长文|magazine|editorial|journal/i.test(p)) return "editorial";
  if (/音乐节|演唱会|演出|展览|沙龙|派对|市集|啤酒节|周年庆|快闪|festival|concert|exhibition|party/i.test(p)) return "poster";
  return "landing";
}

// palette cues in natural language → candidate palettes (the first match wins, then seeded pick)
const STYLE_HINTS = [
  [/复古|怀旧|retro|vintage|招贴|孔版|riso|印刷感|老海报/i, ["retro", "riso", "paper", "ember"]],
  [/赛博|霓虹|neon|cyber|科幻|未来感|futur/i, ["neon", "midnight", "tech"]],
  [/黑白|monochrome|mono/i, ["mono", "noir", "paper"]],
  [/极简|简约|性冷淡|minimal|swiss|瑞士/i, ["mono", "paper", "noir"]],
  [/奢华|高端|轻奢|高级感|lux|premium|黑金|gold|elegant/i, ["luxe", "noir", "midnight"]],
  [/暗色|深色|夜间|黑夜|dark|night|midnight/i, ["dark", "midnight", "neon"]],
  [/温暖|温馨|治愈|暖色|暖调|warm|cozy|手作|木质/i, ["warm", "ember", "clay", "paper"]],
  [/活泼|可爱|甜美|少女|多巴胺|元气|playful|cute|fun|party|派对/i, ["sunset", "playful", "lavender", "riso"]],
  [/粉色|玫瑰|浪漫|玫瑰色|rose|pink|romantic|婚礼/i, ["rosewater", "playful", "riso"]],
  [/紫色|香芋|紫调|purple|violet|lavender|梦幻/i, ["lavender", "tech", "playful"]],
  [/橙色|落日|日落|暖阳|橘子|sunset|orange/i, ["ember", "sunset", "warm"]],
  [/海边|海洋|海风|清凉|夏天|ocean|sea|beach|summer/i, ["ocean", "glacier", "cobalt"]],
  [/森林|森系|自然|植物|有机|森野|forest|botanical|nature|环保/i, ["forest", "matcha", "fresh"]],
  [/清新|健康|运动|活力|fresh|healthy|sport/i, ["fresh", "matcha", "glacier"]],
  [/抹茶|茶|抹茶绿|matcha|tea/i, ["matcha", "forest", "fresh"]],
  [/科技|智能|未来|数字化|saas|软件|ai|tech|digital/i, ["tech", "cobalt", "midnight", "glacier", "neon"]],
  [/商务|企业|金融|法律|咨询|专业|corporate|finance|b2b|consult|business/i, ["corporate", "cobalt", "mono"]]
];

const KIND_PALETTES = {
  poster: ["riso", "retro", "sunset", "neon", "cobalt", "ember", "noir"],
  menu: ["warm", "ember", "paper", "clay", "forest", "retro"],
  brand: ["paper", "noir", "riso", "cobalt", "mono", "forest"],
  editorial: ["paper", "noir", "mono", "forest", "luxe", "warm"],
  app: ["tech", "playful", "sunset", "lavender", "cobalt", "fresh"],
  dashboard: ["tech", "cobalt", "midnight", "minimal", "glacier"]
};

const STYLE_ALIAS = {
  minimal: ["mono", "paper", "minimal", "noir", "corporate"],
  tech: ["tech", "cobalt", "glacier", "midnight", "neon", "dark"],
  dark: ["dark", "midnight", "neon", "noir", "luxe", "sunset"],
  warm: ["warm", "ember", "clay", "paper", "retro"],
  luxe: ["luxe", "noir", "midnight", "paper"],
  playful: ["playful", "rosewater", "lavender", "sunset", "riso"],
  fresh: ["fresh", "matcha", "forest", "ocean", "glacier"],
  corporate: ["corporate", "cobalt", "minimal", "mono"],
  retro: ["retro", "riso", "ember", "paper", "clay"],
  neon: ["neon", "midnight", "sunset", "tech"],
  editorial: ["paper", "noir", "mono", "serif", "forest"],
  serif: ["paper", "forest", "luxe", "warm"]
};

const TOPIC_PALETTES = {
  food: ["warm", "ember", "clay", "retro", "paper", "rosewater"],
  fitness: ["fresh", "cobalt", "sunset", "matcha", "ocean", "glacier"],
  travel: ["ocean", "fresh", "forest", "glacier", "paper", "sunset"],
  portfolio: ["paper", "noir", "mono", "riso", "minimal", "lavender", "retro"],
  ecommerce: ["playful", "rosewater", "lavender", "warm", "clay", "riso"],
  saas: ["tech", "cobalt", "midnight", "minimal", "glacier", "dark", "neon"],
  generic: ["minimal", "paper", "cobalt", "warm", "lavender", "retro", "fresh"]
};

function pickPaletteKey(prompt, topic, opts, rnd, kind) {
  const o = opts || {};
  if (o.themeKey && DC.THEME_PRESETS[o.themeKey]) return o.themeKey;
  const explicit = String(o.theme || o.style || "").toLowerCase();
  if (explicit && STYLE_ALIAS[explicit]) return pick(rnd, STYLE_ALIAS[explicit].slice(0, 4));
  if (explicit && DC.THEME_PRESETS[explicit]) return explicit;
  const s = String(prompt || "");
  for (const [re, keys] of STYLE_HINTS) if (re.test(s)) return pick(rnd, keys.slice(0, 3));
  if (kind && KIND_PALETTES[kind]) return pick(rnd, KIND_PALETTES[kind]);
  return pick(rnd, TOPIC_PALETTES[topic] || TOPIC_PALETTES.generic);
}

function pickThemeKey(prompt, topic, explicitStyle, explicitTheme) {
  if (explicitTheme && DC.THEME_PRESETS[explicitTheme]) return explicitTheme;
  if (explicitStyle && DC.THEME_PRESETS[explicitStyle]) return explicitStyle;
  return pickPaletteKey(prompt, topic, { style: explicitStyle, theme: explicitTheme }, rngFrom(hashStr(String(prompt || ""))));
}

/* ---------------- brief parsing helpers ---------------- */

function extractBrand(prompt, pack) {
  const q = String(prompt).match(/[「《"“']([^」》"”']{2,14})[」》"”']/);
  if (q) return q[1].trim();
  const latin = String(prompt).match(/\b([A-Z][A-Za-z0-9]{2,14})\b/);
  if (latin && !/^(The|And|For|With|App|Web|AI|SaaS|UI|UX|New)$/.test(latin[1])) return latin[1];
  return pack.brands[hashStr(String(prompt)) % pack.brands.length];
}

// Pull the subject out of the prompt: "为独立咖啡店做一张复古开业海报" → "独立咖啡店开业"
function titleFromPrompt(p) {
  const first = String(p || "").split(/[，,。.;；!！?？\n]/).map((s) => s.trim()).filter(Boolean)[0] || "";
  let s = first
    .replace(/^(请|帮我|给我|帮忙|麻烦|我要|我想|想要|来|做|设计|生成|画|制作)[\s:：]*/i, "")
    .replace(/^(please\s+|create\s+|design\s+|make\s+|draw\s+|generate\s+)/i, "")
    .replace(/^(帮我|给我|帮忙|麻烦|我要|我想|想要|为|给)\s*/g, "")
    .replace(/(做|设计|生成|画|制作|来|要)?\s*(一张|一个|一款|一套|一份|个|张)/g, "")
    .replace(/[「」『』《》""'']/g, "")
    .replace(/(的)?(首页界面|界面设计|界面|首页|页面|官网|官方网站|网站|宣传海报|宣传图|海报|封面|菜单|价目表|长图|品牌设计规范|品牌视觉规范|设计规范|品牌规范|视觉规范|品牌手册|手册|规范)/g, "")
    .replace(/\s*\b(app|ui|ux|landing\s*page|landing|website|web\s*page|webpage|poster|flyer|homepage|home\s*screen|screen|dashboard\s*ui|dashboard|banner|design|menu|cover)\b\s*/gi, " ")
    .replace(/(复古|怀旧|极简|简约|清新|自然|温暖|温馨|治愈|暗色|深色|亮色|科技感|科技风|科技|活泼|可爱|霓虹|赛博朋克|赛博|高级感|奢华|轻奢|商务风|文艺风|手绘风|插画风)/g, "")
    .replace(/\s+/g, " ").trim();
  s = s.replace(/^[的与和·\-\s:：]+|[的与和·\-\s:：]+$/g, "");
  if (!s) return "";
  return s.length >= 2 && s.length <= 16 ? s : "";
}

/* ---------------- section content builders ---------------- */

const STEP_COPY = {
  zh: [
    { title: "下载并注册", desc: "30 秒完成，无需绑定银行卡。" },
    { title: "设定你的目标", desc: "选一个最想改善的方向。" },
    { title: "每天看到进步", desc: "数据与提醒帮你坚持下去。" }
  ],
  en: [
    { title: "Download & sign up", desc: "30 seconds, no card needed." },
    { title: "Pick your goal", desc: "Choose the one thing to improve." },
    { title: "Watch progress", desc: "Data and nudges keep you going." }
  ]
};

function posterMeta(topic, zh) {
  const zhMap = {
    food: [{ label: "时间", value: "6月18日 09:00" }, { label: "地点", value: "梧桐路 27 号" }, { label: "福利", value: "前 50 杯半价" }],
    fitness: [{ label: "时间", value: "周一至周日 07:00–22:00" }, { label: "地点", value: "城市运动空间 3F" }, { label: "体验价", value: "¥99 / 次" }],
    travel: [{ label: "时间", value: "全年可约" }, { label: "地点", value: "山野与海边 38 处" }, { label: "起价", value: "¥680 / 晚" }],
    portfolio: [{ label: "展期", value: "2026.06.18 – 07.02" }, { label: "地点", value: "西岸艺术中心 B1" }, { label: "开幕", value: "周六 15:00" }],
    ecommerce: [{ label: "时间", value: "新季上新 · 限时 7 天" }, { label: "福利", value: "满 ¥199 包邮" }, { label: "系列", value: "晨间收纳 6 件" }],
    saas: [{ label: "时间", value: "2026.07.08 14:00" }, { label: "形式", value: "线上发布 · 免费预约" }, { label: "亮点", value: "AI 工作流首秀" }],
    generic: [{ label: "时间", value: "2026.06.18 19:30" }, { label: "地点", value: "城市中心 · 艺术空间" }, { label: "门票", value: "免费入场" }]
  };
  const enMap = {
    food: [{ label: "WHEN", value: "Jun 18 · 09:00" }, { label: "WHERE", value: "27 Wutong Rd" }, { label: "OFFER", value: "First 50 cups half price" }],
    fitness: [{ label: "HOURS", value: "Mon–Sun · 07:00–22:00" }, { label: "WHERE", value: "Urban Studio · 3F" }, { label: "TRIAL", value: "$19 / class" }],
    travel: [{ label: "SEASON", value: "All year" }, { label: "WHERE", value: "38 hidden stays" }, { label: "FROM", value: "$96 / night" }],
    portfolio: [{ label: "DATES", value: "Jun 18 – Jul 02, 2026" }, { label: "WHERE", value: "West Bund · B1" }, { label: "OPENING", value: "Sat 15:00" }],
    ecommerce: [{ label: "WHEN", value: "New season · 7 days" }, { label: "OFFER", value: "Free shipping over $60" }, { label: "RANGE", value: "Morning storage · 6 pieces" }],
    saas: [{ label: "WHEN", value: "Jul 08, 2026 · 14:00" }, { label: "FORMAT", value: "Online launch · free RSVP" }, { label: "HIGHLIGHT", value: "AI workflow premieres" }],
    generic: [{ label: "WHEN", value: "Jun 18, 2026 · 19:30" }, { label: "WHERE", value: "Downtown Art Space" }, { label: "ENTRY", value: "Free entry" }]
  };
  return (zh ? zhMap : enMap)[topic] || (zh ? zhMap.generic : enMap.generic);
}

function posterBadge(zh, rnd) {
  return pick(rnd, zh ? ["限时早鸟", "现已开票", "仅此一天", "新店开业", "免费入场", "本季限定"] : ["EARLY BIRD", "NOW OPEN", "ONE NIGHT ONLY", "LIMITED", "FREE ENTRY", "NEW SEASON"]);
}

function featureItems(pack, max) {
  return (pack.features && pack.features.items ? pack.features.items : []).slice(0, max || 4);
}

function galleryFromPack(pack, max) {
  const items = featureItems(pack, 6).map((it) => ({ title: String(it.title || "").slice(0, 18), tag: String(it.desc || "").slice(0, 22), icon: it.icon }));
  const b = (pack.showcase && pack.showcase.bullets) || [];
  b.forEach((t) => items.push({ title: String(t).slice(0, 18), tag: "", icon: "" }));
  return items.slice(0, max || 5);
}

function menuGroupsFromPack(pack, zh, rnd) {
  const items = featureItems(pack, 4);
  const price = () => "¥" + (18 + Math.floor(rnd() * 32));
  const groups = [];
  const g1 = items.slice(0, 2).map((it) => ({ name: String(it.title).slice(0, 12), desc: String(it.desc || "").slice(0, 34), price: price() }));
  const g2 = items.slice(2, 4).map((it) => ({ name: String(it.title).slice(0, 12), desc: String(it.desc || "").slice(0, 34), price: price() }));
  if (g1.length) groups.push({ name: zh ? "招牌 · SIGNATURE" : "SIGNATURE", items: g1 });
  if (g2.length) groups.push({ name: zh ? "精选 · SELECTION" : "SELECTION", items: g2 });
  if (!groups.length) groups.push({ name: "SIGNATURE", items: [{ name: zh ? "今日特选" : "Today's pick", desc: "", price: price() }] });
  return groups;
}

/* ---------------- per-kind plans: each returns an ops array after meta ---------------- */

function planPoster(o) {
  const { zh, pack, rnd, title, brand, palette, topic } = o;
  const secs = [];
  const bgChoices = palette.dark ? ["inverse", "gradient", "inverse"] : (["retro", "riso", "playful", "corporate"].includes(palette.style) ? ["primary", "gradient", "contrast", "primary"] : ["gradient", "plain", "alt"]);
  const pbg = pick(rnd, bgChoices);
  const hero = pack.hero || {};
  secs.push({ type: "poster", kicker: (hero.eyebrow || brand) + " · " + (zh ? "特别企划" : "SPECIAL"), title: title || hero.title, subtitle: hero.subtitle, badge: posterBadge(zh, rnd), primary: hero.primary, secondary: chance(rnd, 0.55) ? hero.secondary : "", meta: posterMeta(topic, zh), bg: pbg });
  if (chance(rnd, 0.72)) secs.push({ type: "marquee", items: featureItems(pack, 4).map((it) => it.title), bg: (pbg === "primary" || pbg === "contrast") ? "inverse" : pick(rnd, ["primary", "inverse", "inverse"]) });
  const feat = Object.assign({}, pack.features || {}, { title: (pack.features && pack.features.title) || "" });
  if (chance(rnd, 0.5)) secs.push({ type: "bento", title: feat.title, subtitle: pack.features && pack.features.subtitle, items: featureItems(pack, 3 + (chance(rnd, 0.5) ? 1 : 0)) });
  else secs.push({ type: "features", variant: "numbered", title: feat.title, items: featureItems(pack, 3) });
  if (chance(rnd, 0.5) && ["portfolio", "food", "ecommerce", "travel", "fitness"].includes(topic)) secs.push({ type: "gallery", eyebrow: zh ? "现场与作品" : "SCENES", items: galleryFromPack(pack, 4 + (chance(rnd, 0.5) ? 1 : 0)) });
  if (chance(rnd, 0.45)) { const q = (pack.testimonials && pack.testimonials.items && pack.testimonials.items[0]) || null; if (q) secs.push({ type: "quote", quote: q.quote, name: q.name, role: q.role }); }
  const cta = pack.cta || { title: hero.primary ? hero.primary : (zh ? "别错过" : "Don't miss it"), subtitle: hero.subtitle, primary: hero.primary, secondary: hero.secondary };
  secs.push({ type: "cta", variant: chance(rnd, 0.65) ? "banner" : "", title: cta.title, subtitle: cta.subtitle, primary: cta.primary, secondary: cta.secondary });
  secs.push({ type: "footer", variant: "minimal", brand: brand, tagline: (pack.footer && pack.footer.tagline) || hero.subtitle, links: (pack.footer && pack.footer.links) || [] });
  return secs;
}

function planMenu(o) {
  const { zh, pack, rnd, title, brand } = o;
  const secs = [];
  const hero = pack.hero || {};
  const bg = pick(rnd, ["plain", "gradient", "inverse"]);
  secs.push({ type: "poster", kicker: zh ? "MENU · 今日供应" : "MENU · SERVED DAILY", title: title || brand, subtitle: hero.subtitle, badge: zh ? "每日现做" : "FRESH DAILY", meta: posterMeta(o.topic, zh).slice(0, 2), bg: bg });
  secs.push({ type: "menu", eyebrow: zh ? "价目" : "PRICE LIST", title: zh ? "今日菜单" : "Today's Menu", subtitle: pack.features && pack.features.subtitle, groups: menuGroupsFromPack(pack, zh, rnd) });
  if (chance(rnd, 0.55)) secs.push({ type: "marquee", items: featureItems(pack, 4).map((it) => it.title), bg: "primary" });
  const q = (pack.testimonials && pack.testimonials.items && pack.testimonials.items[0]) || null;
  if (q && chance(rnd, 0.7)) secs.push({ type: "quote", quote: q.quote, name: q.name, role: q.role });
  secs.push({ type: "gallery", eyebrow: zh ? "店内一角" : "IN THE ROOM", items: galleryFromPack(pack, 3).map((g) => ({ title: g.title, tag: "", icon: g.icon })) });
  secs.push({ type: "cta", variant: "banner", title: zh ? "现在预订你的座位" : "Reserve your table", subtitle: zh ? "营业时间 08:00 – 21:00，周末供应早午餐。" : "Open 08:00 – 21:00, brunch on weekends.", primary: hero.primary || (zh ? "预约到店" : "Book a table"), secondary: hero.secondary || "" });
  secs.push({ type: "footer", variant: "minimal", brand: brand, tagline: (pack.footer && pack.footer.tagline) || hero.subtitle, links: (pack.footer && pack.footer.links) || [] });
  return secs;
}

function planApp(o) {
  const { zh, pack, rnd, brand } = o;
  const secs = [];
  const hero = pack.hero || {};
  secs.push({ type: "nav", brand: brand, links: zh ? ["功能", "界面", "评价", "下载"] : ["Features", "Screens", "Reviews", "Download"], cta: hero.primary || (zh ? "立即下载" : "Get the app") });
  secs.push({
    type: "hero", variant: pick(rnd, ["center", "center", "left"]), bg: "gradient",
    eyebrow: (hero.eyebrow || brand) + " · " + (zh ? "iOS / Android" : "iOS / Android"),
    title: hero.title, subtitle: hero.subtitle, primary: hero.primary, secondary: hero.secondary,
    stats: (pack.stats || []).slice(0, 3).map((s) => ({ value: s.value, label: s.label }))
  });
  secs.push({ type: "mock", variant: "phone", bg: pick(rnd, ["plain", "alt", "soft"]) });
  secs.push({ type: "bento", eyebrow: zh ? "核心体验" : "CORE EXPERIENCE", title: pack.features && pack.features.title, subtitle: pack.features && pack.features.subtitle, items: featureItems(pack, 4) });
  secs.push({ type: "steps", title: zh ? "三步开始使用" : "Up and running in three steps", items: STEP_COPY[zh ? "zh" : "en"] });
  if (chance(rnd, 0.5)) secs.push({ type: "kpi", title: zh ? "用户数据" : "By the numbers", items: (pack.stats || []).map((s, i) => ({ value: s.value, label: s.label, delta: (chance(rnd, 0.5) ? "+" : "-") + (1 + Math.floor(rnd() * 30)) + "." + Math.floor(rnd() * 9) + "%" })) });
  else if (pack.testimonials) secs.push({ type: "testimonials", eyebrow: zh ? "用户评价" : "REVIEWS", title: pack.testimonials.title, items: pack.testimonials.items.slice(0, 2) });
  const cta = pack.cta || {};
  secs.push({ type: "cta", variant: chance(rnd, 0.6) ? "banner" : "", title: cta.title || hero.title, subtitle: cta.subtitle || hero.subtitle, primary: cta.primary || hero.primary, secondary: cta.secondary || "" });
  secs.push({ type: "footer", variant: "minimal", brand: brand, tagline: (pack.footer && pack.footer.tagline) || hero.subtitle, links: (pack.footer && pack.footer.links) || [] });
  return secs;
}

function planDashboard(o) {
  const { zh, pack, rnd, brand } = o;
  const secs = [];
  const hero = pack.hero || {};
  secs.push({ type: "nav", brand: brand, links: zh ? ["概览", "报表", "自动化", "设置"] : ["Overview", "Reports", "Automation", "Settings"], cta: hero.primary || (zh ? "免费试用" : "Start free") });
  secs.push({ type: "hero", variant: "left", bg: pick(rnd, ["plain", "gradient"]), eyebrow: (zh ? "数据面板" : "DASHBOARD") + " · " + (hero.eyebrow || brand), title: hero.title, subtitle: hero.subtitle, primary: hero.primary, secondary: hero.secondary });
  secs.push({ type: "kpi", title: zh ? "关键指标" : "Key metrics", items: (pack.stats || []).map((s) => ({ value: s.value, label: s.label, delta: (chance(rnd, 0.6) ? "+" : "-") + (1 + Math.floor(rnd() * 24)) + "." + Math.floor(rnd() * 9) + "%" })) });
  secs.push({ type: "mock", variant: pick(rnd, ["dashboard", "dashboard", "chart"]), bg: "alt" });
  secs.push({ type: "features", variant: "outline", eyebrow: zh ? "能力模块" : "MODULES", title: pack.features && pack.features.title, subtitle: pack.features && pack.features.subtitle, columns: 4, items: featureItems(pack, 4) });
  if (chance(rnd, 0.6)) secs.push({ type: "steps", title: zh ? "接入流程" : "How onboarding works", items: STEP_COPY[zh ? "zh" : "en"] });
  const cta = pack.cta || {};
  secs.push({ type: "cta", variant: "banner", title: cta.title || hero.title, subtitle: cta.subtitle || hero.subtitle, primary: cta.primary || hero.primary, secondary: cta.secondary || "" });
  secs.push({ type: "footer", variant: "minimal", brand: brand, tagline: (pack.footer && pack.footer.tagline) || hero.subtitle, links: (pack.footer && pack.footer.links) || [] });
  return secs;
}

function planEditorial(o) {
  const { zh, pack, rnd, brand, palette } = o;
  const secs = [];
  const hero = pack.hero || {};
  secs.push({ type: "nav", brand: brand, links: pl(zh, ["专栏", "专题", "作者", "订阅"], ["Columns", "Stories", "Authors", "Subscribe"]), cta: zh ? "订阅周刊" : "Subscribe" });
  secs.push({ type: "hero", variant: "left", bg: "plain", eyebrow: (zh ? "专栏 · 第 12 期" : "ISSUE 12 · ESSAY"), title: hero.title, subtitle: hero.subtitle, primary: zh ? "开始阅读" : "Start reading", secondary: zh ? "本期目录" : "In this issue" });
  const items = featureItems(pack, 3).map((it, i) => ({ tag: "0" + (i + 1) + " · " + String(it.title).slice(0, 10), title: it.title, text: (it.desc || "") + (zh ? " 真正难的是在细节里保持一致的判断。" : " The hard part is keeping a consistent point of view in the details.") }));
  secs.push({ type: "editorial", items: items });
  const q = (pack.testimonials && pack.testimonials.items && pack.testimonials.items[0]) || { quote: hero.subtitle, name: brand, role: zh ? "编者按" : "Editor's note" };
  secs.push({ type: "quote", quote: q.quote, name: q.name, role: q.role });
  secs.push({ type: "gallery", eyebrow: zh ? "视觉档案" : "VISUAL ARCHIVE", items: galleryFromPack(pack, 4) });
  if (chance(rnd, 0.5) && pack.faq) secs.push({ type: "faq", title: pack.faq.title, items: pack.faq.items.slice(0, 2) });
  secs.push({ type: "footer", variant: "minimal", brand: brand, tagline: (pack.footer && pack.footer.tagline) || hero.subtitle, links: (pack.footer && pack.footer.links) || [] });
  return secs;
}

function planBrand(o) {
  const { zh, pack, rnd, brand, title } = o;
  const secs = [];
  const hero = pack.hero || {};
  secs.push({ type: "poster", kicker: "BRAND GUIDELINES · " + (zh ? "品牌视觉规范" : "VISUAL IDENTITY"), title: title || brand, subtitle: hero.subtitle, badge: "V1.0", edition: (zh ? "2026 · 规范手册" : "2026 · BRAND BOOK"), meta: [{ label: zh ? "版本" : "VERSION", value: "v1.0" }, { label: zh ? "更新" : "UPDATED", value: "2026.06" }, { label: zh ? "范围" : "SCOPE", value: zh ? "品牌 · 数字 · 印刷" : "Brand · Digital · Print" }], bg: pick(rnd, ["gradient", "inverse", "plain"]) });
  secs.push({ type: "swatches", eyebrow: zh ? "01 · 基础系统" : "01 · FOUNDATIONS", title: zh ? "色彩与字体" : "Color & Type", caption: zh ? "主色承担识别，中性色承担阅读，强调色只用在关键动作上。" : "Primary carries identity, neutrals carry reading, accent is reserved for key actions." });
  secs.push({ type: "features", variant: "numbered", eyebrow: zh ? "02 · 设计原则" : "02 · PRINCIPLES", title: pack.features && pack.features.title, items: featureItems(pack, 4) });
  secs.push({ type: "marquee", items: zh ? ["一致的", "克制的", "可延展的", brand] : ["CONSISTENT", "RESTRAINED", "SCALABLE", brand], bg: "primary" });
  secs.push({ type: "footer", variant: "minimal", brand: brand, tagline: hero.subtitle, links: (pack.footer && pack.footer.links) || [] });
  return secs;
}

function pl(zh, a, b) { return zh ? a : b; }

function planLanding(o) {
  const { zh, pack, rnd, brand, topic, palette, mobile } = o;
  const secs = [];
  const hero = pack.hero || {};
  secs.push({ type: "nav", brand: brand, links: pack.nav && pack.nav.links, cta: pack.nav && pack.nav.cta });
  // hero archetype chosen by topic + palette + seeded rnd
  const heroChoices = topic === "portfolio" ? ["split", "left", "poster"] : topic === "saas" ? ["split", "center", "split", "poster"] : topic === "food" || topic === "travel" ? ["center", "poster", "split", "center"] : ["center", "split", "poster"];
  const hv = pick(rnd, heroChoices);
  if (hv === "split") {
    secs.push({ type: "hero", variant: "split", bg: pick(rnd, ["plain", "gradient"]), eyebrow: hero.eyebrow, title: hero.title, subtitle: hero.subtitle, primary: hero.primary, secondary: hero.secondary, mock: topic === "saas" || topic === "fitness" ? pick(rnd, ["browser", "dashboard"]) : "browser", stats: (pack.stats || []).slice(0, 3).map((s) => ({ value: s.value, label: s.label })) });
  } else if (hv === "poster") {
    secs.push({ type: "hero", variant: "poster", bg: pick(rnd, palette.dark ? ["gradient", "inverse"] : ["gradient", "soft", "gradient"]), eyebrow: hero.eyebrow, title: hero.title, subtitle: hero.subtitle, badge: posterBadge(zh, rnd), primary: hero.primary, secondary: hero.secondary, meta: posterMeta(topic, zh).slice(0, 3) });
  } else {
    secs.push({ type: "hero", variant: hv === "left" ? "left" : "center", bg: "gradient", eyebrow: hero.eyebrow, title: hero.title, subtitle: hero.subtitle, primary: hero.primary, secondary: hero.secondary, stats: (pack.stats || []).slice(0, 3).map((s) => ({ value: s.value, label: s.label })) });
  }
  if (pack.logos && chance(rnd, 0.8)) secs.push({ type: "logos", title: pack.logos, items: zh ? ["Northwind", "Lumina", "Vertex", "Nimbus", "Acme"] : ["Northwind", "Lumina", "Vertex", "Nimbus", "Acme"] });
  if (pack.features) {
    const fv = rnd();
    const feats = Object.assign({}, pack.features);
    if (fv < 0.38 && feats.items && feats.items.length >= 3) secs.push({ type: "bento", eyebrow: feats.eyebrow, title: feats.title, subtitle: feats.subtitle, items: feats.items.slice(0, 3 + (feats.items.length >= 4 ? 1 : 0)) });
    else if (fv < 0.58) secs.push({ type: "features", variant: "numbered", eyebrow: feats.eyebrow, title: feats.title, subtitle: feats.subtitle, items: feats.items.slice(0, 4) });
    else secs.push({ type: "features", eyebrow: feats.eyebrow, title: feats.title, subtitle: feats.subtitle, columns: feats.columns, items: feats.items });
  }
  const galleryWanted = ["portfolio", "ecommerce", "travel", "food"].includes(topic) && chance(rnd, 0.55);
  const gallerySec = galleryWanted ? { type: "gallery", eyebrow: zh ? "精选" : "SELECTED", title: zh ? "看看这些作品" : "Selected work", items: galleryFromPack(pack, 4 + (chance(rnd, 0.5) ? 1 : 0)) } : null;
  if (gallerySec && chance(rnd, 0.5)) secs.push(gallerySec);
  if (pack.showcase && chance(rnd, 0.82)) secs.push(Object.assign({ type: "showcase" }, pack.showcase));
  if (gallerySec && !secs.includes(gallerySec)) secs.push(gallerySec);
  if (pack.stats && chance(rnd, 0.88)) secs.push({ type: "stats", items: pack.stats });
  if (pack.pricing) secs.push(Object.assign({ type: "pricing" }, pack.pricing));
  if (pack.testimonials && chance(rnd, 0.88)) secs.push(Object.assign({ type: "testimonials" }, pack.testimonials));
  if (pack.faq) secs.push(Object.assign({ type: "faq" }, pack.faq));
  if (pack.contact) secs.push(Object.assign({ type: "contact" }, pack.contact));
  if (pack.cta) secs.push(Object.assign({ type: "cta", variant: !mobile && chance(rnd, 0.45) ? "banner" : "" }, pack.cta));
  secs.push({ type: "footer", variant: chance(rnd, 0.45) ? "minimal" : "", brand: brand, tagline: pack.footer && pack.footer.tagline, links: pack.footer && pack.footer.links });
  return secs;
}

const PLANNERS = { landing: planLanding, poster: planPoster, app: planApp, dashboard: planDashboard, menu: planMenu, editorial: planEditorial, brand: planBrand };

/**
 * Build the same NDJSON op list the LLM would stream: a brief-driven art direction + blocks.
 * opts: { width, style?, theme?, name?, lang?, kind?, topic? }
 */
function localPlan(prompt, opts) {
  const o = opts || {};
  const p = String(prompt || "").trim();
  const lang = o.lang || detectLang(p);
  const zh = lang === "zh";
  const topic = o.topic || detectTopic(p);
  const kind = (o.kind && PLANNERS[o.kind]) ? o.kind : detectKind(p);
  const rnd = rngFrom(hashStr(p + "|" + kind + "|" + (o.style || "") + "|" + (o.theme || "")));
  const paletteKey = pickPaletteKey(p, topic, o, rnd, kind);
  const palette = DC.normalizeTheme(DC.THEME_PRESETS[paletteKey]);
  const packRoot = PACKS[topic] || PACKS.generic;
  const pack = packRoot[lang] || packRoot.zh;
  const brand = o.name || extractBrand(p, pack);
  const title = titleFromPrompt(p);
  const W = Number(o.width) || 1200;
  const pageName = (() => {
    if (kind === "poster") return (title || pack.hero.title) + (zh ? " · 海报" : " · Poster");
    if (kind === "menu") return (title || brand) + (zh ? " · 菜单" : " · Menu");
    if (kind === "brand") return (title || brand) + (zh ? " · 品牌规范" : " · Brand Kit");
    if (kind === "editorial") return (title || brand) + (zh ? " · 专栏" : " · Journal");
    if (kind === "dashboard") return (title || brand) + (zh ? " · 数据面板" : " · Dashboard");
    if (kind === "app") return (title || brand) + (zh ? " · App 界面" : " · App UI");
    return brand + " · " + (packRoot.page[lang] || packRoot.page.zh);
  })();
  const secs = PLANNERS[kind]({ zh, lang, pack, packRoot, rnd, title, brand, palette, topic, mobile: W < 640, topicLabel: kind });
  const themeOut = Object.assign({}, palette, { name: palette.name, kind: kind, palette: paletteKey });
  const ops = [{ op: "meta", name: pageName, kind: kind, palette: paletteKey, theme: themeOut }];
  secs.forEach((s) => { if (s && s.type) ops.push(Object.assign({ op: "section" }, s)); });
  ops.push({ op: "done" });
  return { ops: ops, brand: brand, topic: topic, kind: kind, lang: lang, themeKey: paletteKey, theme: themeOut, name: pageName };
}

/* ---------------- offline refine ---------------- */

const COLOR_WORDS = [
  [/橙|orange/i, "#ea580c"], [/红|red/i, "#dc2626"], [/蓝|blue/i, "#2563eb"], [/绿|green/i, "#16a34a"],
  [/紫|purple|violet/i, "#7c3aed"], [/粉|pink/i, "#ec4899"], [/青|teal|cyan/i, "#0d9488"],
  [/金|gold/i, "#b8935a"], [/黑|black/i, "#111827"], [/棕|咖|brown/i, "#92400e"]
];

const PALETTE_WORDS = [
  [/复古|retro|vintage/i, "retro"], [/孔版|riso|荧光/i, "riso"], [/霓虹|neon|赛博/i, "neon"],
  [/黑白|noir|monochrome/i, "noir"], [/奢华|高级|黑金|lux|premium/i, "luxe"], [/暖|温馨|warm|cozy/i, "warm"],
  [/森|森林|自然|forest|nature/i, "forest"], [/抹茶|茶绿|matcha/i, "matcha"], [/香芋|紫|lavender|purple/i, "lavender"],
  [/玫瑰|粉|rose|romantic/i, "rosewater"], [/海|ocean|blue|蓝调/i, "ocean"], [/纸感|杂志|paper|editorial/i, "paper"],
  [/极简|简约|minimal/i, "mono"], [/企业|商务|corporate/i, "corporate"], [/科技|tech/i, "tech"]
];

const TYPE_WORDS = [
  [/价格|定价|套餐|pricing|plan/i, "pricing"], [/评价|口碑|testimonial|review/i, "testimonials"],
  [/常见问题|问答|faq/i, "faq"], [/统计|数据|指标|stats|metric/i, "stats"],
  [/联系|表单|contact|form/i, "contact"], [/品牌墙|合作品牌|logo/i, "logos"],
  [/展示|预览|截图|showcase/i, "showcase"], [/画廊|作品|gallery|work/i, "gallery"],
  [/菜单|价目|menu/i, "menu"], [/步骤|流程|steps|process/i, "steps"], [/引言|金句|quote/i, "quote"],
  [/卡片|kpi/i, "kpi"], [/便当|bento/i, "bento"], [/规范|色板|swatch/i, "swatches"],
  [/特性|功能|优势|feature/i, "features"], [/行动|号召|cta/i, "cta"], [/页脚|footer/i, "footer"]
];

function defaultSection(type, lang, theme) {
  const zh = lang === "zh";
  const saas = PACKS.saas[lang] || PACKS.saas.zh;
  switch (type) {
    case "pricing": return saas.pricing;
    case "testimonials": return saas.testimonials;
    case "faq": return saas.faq;
    case "stats": return { title: zh ? "用数据说话" : "Numbers that matter", items: saas.stats };
    case "contact": return PACKS.generic[lang].contact || saas.cta;
    case "features": return saas.features;
    case "showcase": return saas.showcase;
    case "cta": return saas.cta;
    case "logos": return { title: zh ? "受到众多团队信赖" : "Trusted by many teams" };
    case "gallery": return { eyebrow: zh ? "精选" : "SELECTED", title: zh ? "看看这些作品" : "Selected work", items: galleryFromPack(saas, 5) };
    case "menu": return { eyebrow: zh ? "价目" : "PRICE LIST", title: zh ? "价目菜单" : "Menu", groups: menuGroupsFromPack(saas, zh, rngFrom(7)) };
    case "steps": return { title: zh ? "三步开始" : "Three steps to start", items: STEP_COPY[zh ? "zh" : "en"] };
    case "quote": return { quote: zh ? "好的设计不是堆砌，而是克制地做对每一个选择。" : "Good design is not about adding more — it is making the right choices.", name: brand0(theme), role: zh ? "设计手记" : "Design notes" };
    case "kpi": return { title: zh ? "关键指标" : "Key metrics", items: saas.stats.map((s) => ({ value: s.value, label: s.label, delta: "+12.4%" })) };
    case "bento": return { title: saas.features.title, items: saas.features.items };
    case "swatches": return { title: zh ? "色彩与字体" : "Color & Type" };
    case "marquee": return { items: saas.features.items.map((i) => i.title).slice(0, 4) };
    default: return saas.features;
  }
}
function brand0() { return "ZBQ"; }

/**
 * Apply simple natural-language refinements without an LLM (palette / colors / dark / add / remove).
 * Returns an array of patch ops (may be empty when the instruction needs an LLM).
 */
function localRefine(instruction, ai, opts) {
  const text = String(instruction || "").trim();
  const o = opts || {};
  const lang = o.lang || detectLang(text || "");
  const theme = (ai && ai.theme) || DC.normalizeTheme({});
  const sections = (ai && ai.sections) || [];
  const ops = [];
  let themePatch = null;

  for (const [re, key] of PALETTE_WORDS) {
    if (re.test(text) && !/橙|红|蓝|绿|粉|金/.test(text)) {
      themePatch = DC.normalizeTheme(Object.assign({}, DC.THEME_PRESETS[key], { name: DC.THEME_PRESETS[key].name, style: DC.THEME_PRESETS[key].style }));
      break;
    }
  }
  if (!themePatch) {
    for (const [re, hex] of COLOR_WORDS) {
      if (re.test(text)) {
        themePatch = Object.assign({}, theme, { primary: hex });
        if (theme.accent === theme.primary) themePatch.accent = hex;
        break;
      }
    }
  }
  if (/暗色|深色|夜间|dark|black theme|night/i.test(text)) {
    themePatch = Object.assign({}, DC.THEME_PRESETS.dark, { primary: theme.primary, accent: theme.accent, font: theme.font, headingFont: theme.headingFont, radius: theme.radius });
  } else if (/浅色|亮色|明亮|light theme|light mode/i.test(text)) {
    themePatch = Object.assign({}, DC.THEME_PRESETS.minimal, { primary: theme.primary, accent: theme.accent, font: theme.font, headingFont: theme.headingFont, radius: theme.radius });
  }
  if (/圆角大|更圆|rounder/i.test(text)) themePatch = Object.assign({}, themePatch || theme, { radius: Math.min(28, (theme.radius || 16) + 8) });
  if (/直角|方一点|锐利|sharper/i.test(text)) themePatch = Object.assign({}, themePatch || theme, { radius: 4 });
  if (themePatch) ops.push({ op: "set_theme", theme: themePatch });

  const wantsRemove = /删|去掉|移除|不要|remove|delete|drop/i.test(text);
  const wantsAdd = /添加|加一个|增加|新增|再来|补充|加个|add|append/i.test(text);

  if (wantsRemove) {
    for (const [re, type] of TYPE_WORDS) {
      if (!re.test(text)) continue;
      const hit = sections.find((s) => s.type === type);
      if (hit) ops.push({ op: "remove_section", id: hit.sid });
    }
  } else if (wantsAdd) {
    let type = "features";
    for (const [re, t] of TYPE_WORDS) { if (re.test(text)) { type = t; break; } }
    if (type === "footer" || type === "nav") type = "cta";
    if (type === "hero") type = "features";
    const sec = defaultSection(type, lang, theme);
    const last = sections.length ? sections[sections.length - 2] || sections[sections.length - 1] : null;
    const after = last ? last.sid : null;
    ops.push({ op: "add_section", after: after, section: Object.assign({ type: type }, sec) });
  }
  return ops;
}

module.exports = { localPlan, localRefine, detectTopic, detectLang, detectKind, pickThemeKey, pickPaletteKey, titleFromPrompt, KIND_LABELS, KINDS, PACKS };
