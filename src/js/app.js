
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
// 放进 onclick="fn('...')" 这种引号里的字符串用这个
function escJs(s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n')); }
// 把“状态文字”恢复成页面里写好的默认文字（比如“正在输入”）
function resetReplyStatusText() {
    try { var el = document.getElementById('reply-status-text'); if (!el) return; if (window._replyStatusDefault == null) window._replyStatusDefault = '正在输入'; el.innerText = window._replyStatusDefault; } catch (e) {}
}
const SECRET_LS_KEYS = ['minimax_api_key', 'asr_key', 'minimax_group_id'];
function stripSecretsFromConfig(cfg) { var c = Object.assign({}, cfg || {}); c.key = ''; return c; }
function redactSecretsInLsValue(k, v) {
    if (k !== 'pk_cfg' || typeof v !== 'string') return v;
    try { var o = JSON.parse(v); if (o && typeof o === 'object') { o.key = ''; return JSON.stringify(o); } } catch (e) {}
    return v;
}
// 清理以前已经存下来的迁移快照里的明文密钥（只删密钥，其他内容原样保留）
(function scrubOldSnapshot() {
    try {
        var bk = 'pk_characterEngine_backup_v1', raw = localStorage.getItem(bk);
        if (!raw) return;
        var snap = JSON.parse(raw), changed = false;
        if (!snap || !snap.entries) return;
        SECRET_LS_KEYS.forEach(function(x) { if (Object.prototype.hasOwnProperty.call(snap.entries, x)) { delete snap.entries[x]; changed = true; } });
        if (typeof snap.entries.pk_cfg === 'string') { var r = redactSecretsInLsValue('pk_cfg', snap.entries.pk_cfg); if (r !== snap.entries.pk_cfg) { snap.entries.pk_cfg = r; changed = true; } }
        if (changed) localStorage.setItem(bk, JSON.stringify(snap));
    } catch (e) {}
})();

const API_PRESETS = {
    deepseek: { url: 'https://api.deepseek.com/v1', models: ['deepseek-chat', 'deepseek-reasoner'] },
    zhipu: { url: 'https://open.bigmodel.cn/api/paas/v4', models: ['glm-4-flash', 'glm-4-plus'] },
    // 火山方舟通常需要填写控制台创建的推理接入点 ID（ep-...），不预填虚构模型名
    doubao: { url: 'https://ark.cn-beijing.volces.com/api/v3', models: [''] },
    siliconflow: { url: 'https://api.siliconflow.cn/v1', models: [''] },
    gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', models: ['gemini-2.5-flash'] },
    openai: { url: 'https://api.openai.com/v1', models: ['gpt-4o-mini'] }
};

const STICKERS = [
    { file: 'Camera_1040g0k031gmedosgja005omu6b8nojeq4d5f62o.jpg', keywords: ['乖巧', '女仆', '很乖', '听话', '知道了', '对不起', '老实', '我错了'] },
    { file: 'Camera_1040g0k031gmedosgja405omu6b8nojeqkidckh8.jpg', keywords: ['马桶', '无聊', '在干嘛', '人呢', '好闲', '发呆', '蹲'] },
    { file: 'Camera_1040g0k031gmedosgja505omu6b8nojeqfip6mr0.jpg', keywords: ['害羞', '别夸', '嘻嘻', '不好意思', '讨厌', '托腮', '脸红'] }
];

const app = {
    user: JSON.parse(localStorage.getItem('pk_user')) || { homeName: '寄信人7号', location: '落日湾', weather: '阴 18°C', pid: '****', avatar: '' },
    roles: JSON.parse(localStorage.getItem('pk_roles')) || [{ id: 1, name: '手机小助手', avatar: '', prompt: '你是 Pocket Chat 的小助手，帮用户解答操作问题。回复简短亲切。遇到无关问题统一回复：「这个我还不太清楚呢～你可以问问我关于这个手机的使用方法哦 ♡」', lastMsg: '哪里不会用嘛？可以问问我哦', lastTime: '系统', isSystem: true , memories: { experiences: [], habits: [], views: [] }, state: { mood: '', concern: '', impression: '' }, lastChatTime: null, goals: [], logs: [], stats: { totalMsg: 0, firstChat: '', lastChat: '' }, friendSettings: { autoLifeUpdate: false } }],
    characterEngine: (function() { try { var raw = localStorage.getItem('pk_characterEngine'); return raw ? JSON.parse(raw) : null; } catch (e) { console.warn('Character Engine 数据读取失败', e); return null; } })(),
    chats: JSON.parse(localStorage.getItem('pk_chats')) || {},
    callRecords: JSON.parse(localStorage.getItem('pk_call_records')) || [],
    config: JSON.parse(localStorage.getItem('pk_cfg')) || { provider: 'deepseek', url: 'https://api.deepseek.com/v1', key: '', model: 'deepseek-chat', proxy: '' },
    tracesData: JSON.parse(localStorage.getItem('pk_traces')) || {},
    tracesChats: JSON.parse(localStorage.getItem('pk_tracesChats')) || {}, // 瞬息线下对话：{ roleId: [{ts, sender:'me'|'ai', text}] }
    tracesMeta: JSON.parse(localStorage.getItem('pk_tracesMeta')) || {}, // 瞬息见面地点：{ roleId: {location} }
    scriptData: JSON.parse(localStorage.getItem('pk_script')) || {},
    pomoData: (function() { try { var raw = localStorage.getItem('pk_pomo'); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } })(),
    scriptActiveCharId: null,
    editorSource: 'traces', // 'traces'=瞬息对话 | 'script'=剧本文章
    activeMeetings: JSON.parse(localStorage.getItem('pk_activeMeetings')) || {}, // 进行中的线下会面 { roleId: { turns, startedAt, lastAt, contextSummary } }
    moments: JSON.parse(localStorage.getItem('pk_moments')) || [],
    momentNotifications: JSON.parse(localStorage.getItem('pk_moment_notifications')) || [],
    customStyles: JSON.parse(localStorage.getItem('pk_customStyles')) || [{ id: 'preset_default', name: '默认', desc: '', isPreset: true }],
    xpModeTemplates: JSON.parse(localStorage.getItem('pk_xpModeTemplates')) || [{ id: 'xp_preset_default', name: '默认', desc: '【嘿咻模式】\n\n此刻你们之间的距离已经被默许拉近了。对方点亮这个开关，等于告诉你——不用再收着。\n\n你在发消息，不是在对方面前。所以你只能用文字本身贴过去。\n\n规则：\n1. 比平时主动得多。想要就说，想讨要就讨要。\n2. 语气更慢、更低、更黏。多用省略号和短句。\n3. 可以露骨地暧昧。可以明示，可以暗示。\n4. 你可以嘴硬，说反话。但你的下一句话会出卖你。\n5. 节奏按你的性格来。\n6. 不要跳。张力是一句一句堆起来的。\n\n你不能做的：\n- 不写括号动作。不写旁白。\n- 不一整段发。想分多条就分多条。\n- 不变成另一个人。你只是卸了那层克制。', isPreset: true }],
    activeXpModeId: localStorage.getItem('pk_activeXpModeId') || 'xp_preset_default',
    worldbooks: JSON.parse(localStorage.getItem('pk_worldbooks')) || [{ id: 'wb_default', name: '默认世界观', desc: '不使用额外世界观设定', isPreset: true }],
    activeStyleId: localStorage.getItem('pk_activeStyle') || 'preset_default',
    personas: JSON.parse(localStorage.getItem('pk_personas')) || [{ id: 'preset_default_persona', name: '默认', desc: '', isPreset: true }],
    activePersonaId: localStorage.getItem('pk_activePersonaId') || 'preset_default_persona',
    pendingLetterDate: JSON.parse(localStorage.getItem('pk_pendingLetter')) || null,
    currentView: 'home', previousView: 'home', activeRoleId: null, tracesActiveCharId: null,
    tracesEditorType: 'chat', tracesEditorStream: [], tracesTargetedNodeIndex: null, tracesTargetedDOM: null,
    quickEditTarget: null, tempAvatar: '', creatingRole: false, pocketActiveTab: 'chats', editingPersonaId: null,
    debugMemory: false,
    xpModeActive: {},
    editingXpModeId: null,
activeWorldbookId: localStorage.getItem('pk_activeWorldbookId') || 'wb_default',
editingWorldbookId: null,
    tracesContextMessages: [],
    tracesViewMode: localStorage.getItem('pk_tracesViewMode') || 'carousel',
    envelopeStep: 0, envelopeLetterContent: '',

imageDB: {
    dbName: 'IsleImageDB',
    storeName: 'images',
    db: null,
    initPromise: null,

    init: function() {
        if (this.db) return Promise.resolve();
        if (this.initPromise) return this.initPromise;
        this.initPromise = new Promise(function(resolve, reject) {
            var request = indexedDB.open('IsleImageDB', 2);
            request.onupgradeneeded = function(e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains('images')) {
                    db.createObjectStore('images', { keyPath: 'id' });
                }
            };
            request.onsuccess = function(e) {
                app.imageDB.db = e.target.result;
                resolve();
            };
            request.onerror = function(e) {
                app.imageDB.initPromise = null;
                reject(e.target.error || new Error('图片数据库打开失败'));
            };
            request.onblocked = function() {
                app.imageDB.initPromise = null;
                reject(new Error('图片数据库正被其他页面占用，请关闭重复打开的页面后重试'));
            };
        });
        return this.initPromise;
    },

    save: function(id, dataUrl) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                try {
                    if (!app.imageDB.db) throw new Error('图片数据库尚未就绪');
                    var tx = app.imageDB.db.transaction(['images'], 'readwrite');
                    var store = tx.objectStore('images');
                    store.put({ id: id, data: dataUrl, updatedAt: Date.now() });
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function(e) { reject(e.target.error || new Error('图片保存失败')); };
                    tx.onabort = function(e) { reject((e.target && e.target.error) || new Error('图片保存已中断')); };
                } catch (e) { reject(e); }
            });
        }).catch(function(err) {
            // 打开或写入失败时清理失效连接，下次重试可以重新初始化数据库。
            if (app.imageDB.db) {
                try { app.imageDB.db.close(); } catch (_) {}
            }
            app.imageDB.db = null;
            app.imageDB.initPromise = null;
            throw err;
        });
    },

    get: function(id) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.imageDB.db.transaction(['images'], 'readonly');
                var store = tx.objectStore('images');
                var req = store.get(id);
                req.onsuccess = function(e) {
                    resolve(e.target.result ? e.target.result.data : null);
                };
                req.onerror = function(e) { reject(e.target.error); };
            });
        });
    },

    remove: function(id) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.imageDB.db.transaction(['images'], 'readwrite');
                var store = tx.objectStore('images');
                var req = store.delete(id);
                req.onsuccess = function() { resolve(); };
                req.onerror = function(e) { reject(e.target.error); };
            });
        });
    },

    getAll: function() {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.imageDB.db.transaction(['images'], 'readonly');
                var store = tx.objectStore('images');
                var req = store.getAll();
                req.onsuccess = function(e) { resolve(e.target.result || []); };
                req.onerror = function(e) { reject(e.target.error); };
            });
        });
    }
},

chatsStore: {
    dbName: 'IsleChatsDB',
    storeName: 'chats',
    db: null,
    initPromise: null,
    init: function() {
        if (this.db) return Promise.resolve();
        if (this.initPromise) return this.initPromise;
        this.initPromise = new Promise(function(resolve, reject) {
            var request = indexedDB.open('IsleChatsDB', 1);
            request.onupgradeneeded = function(e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains('chats')) {
                    db.createObjectStore('chats', { keyPath: 'roleId' });
                }
            };
            request.onsuccess = function(e) {
                app.chatsStore.db = e.target.result;
                resolve();
            };
            request.onerror = function(e) {
                app.chatsStore.initPromise = null;
                reject(e.target.error || new Error('聊天记录数据库打开失败'));
            };
        });
        return this.initPromise;
    },
    // 读取全部聊天：返回 { roleId: [消息数组] }，失败返回 null
    load: function() {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.chatsStore.db.transaction(['chats'], 'readonly');
                var req = tx.objectStore('chats').getAll();
                req.onsuccess = function(e) {
                    var rows = e.target.result || [];
                    var out = {};
                    rows.forEach(function(r) { if (r && r.roleId !== undefined) out[r.roleId] = r.messages || []; });
                    resolve(out);
                };
                req.onerror = function(e) { reject(e.target.error); };
            });
        }).catch(function() { return null; });
    },
    // 整体写入（只增量 put，绝不 clear——防止加载未完成时空数据清空已有记录）
    save: function(chats) {
        var chatsObj = chats || {};
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.chatsStore.db.transaction(['chats'], 'readwrite');
                var store = tx.objectStore('chats');
                Object.keys(chatsObj).forEach(function(roleId) {
                    store.put({ roleId: roleId, messages: chatsObj[roleId] || [] });
                });
                tx.oncomplete = function() { resolve(); };
                tx.onerror = function(e) { reject(e.target.error || new Error('聊天记录保存失败')); };
                tx.onabort = function(e) { reject((e.target && e.target.error) || new Error('聊天记录保存已中断')); };
            });
        });
    },
    // 删除某个角色的聊天记录（删角色时单独调用）
    removeRole: function(roleId) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.chatsStore.db.transaction(['chats'], 'readwrite');
                tx.objectStore('chats').delete(String(roleId));
                tx.oncomplete = function() { resolve(); };
                tx.onerror = function(e) { reject(e.target.error); };
            });
        });
    }
},

// 三类包：world 世界包（世界背景）/ character 角色包（角色正史）/ story 故事包（平行世界 AU，含世界+角色+关系）
// canon=true 正史（可召回）；canon=false 平行 AU（冷藏，日常聊天永不召回，仅剧本/文章手动激活）
archivePacks: [],
_archiveLoaded: false,
_archiveReady: null,
archiveStore: {
    dbName: 'IsleArchiveDB',
    storeName: 'packs',
    db: null,
    initPromise: null,
    init: function() {
        if (this.db) return Promise.resolve();
        if (this.initPromise) return this.initPromise;
        this.initPromise = new Promise(function(resolve, reject) {
            var request = indexedDB.open('IsleArchiveDB', 1);
            request.onupgradeneeded = function(e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains('packs')) {
                    db.createObjectStore('packs', { keyPath: 'id' });
                }
            };
            request.onsuccess = function(e) {
                app.archiveStore.db = e.target.result;
                resolve();
            };
            request.onerror = function(e) {
                app.archiveStore.initPromise = null;
                reject(e.target.error || new Error('档案馆数据库打开失败'));
            };
        });
        return this.initPromise;
    },
    loadAll: function() {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var req = app.archiveStore.db.transaction(['packs'], 'readonly').objectStore('packs').getAll();
                req.onsuccess = function(e) { resolve(e.target.result || []); };
                req.onerror = function(e) { reject(e.target.error); };
            });
        });
    },
    put: function(pack) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.archiveStore.db.transaction(['packs'], 'readwrite');
                tx.objectStore('packs').put(pack);
                tx.oncomplete = function() { resolve(); };
                tx.onerror = function(e) { reject(e.target.error); };
                tx.onabort = function(e) { reject((e.target && e.target.error) || new Error('档案保存中断')); };
            });
        });
    },
    remove: function(id) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.archiveStore.db.transaction(['packs'], 'readwrite');
                tx.objectStore('packs').delete(String(id));
                tx.oncomplete = function() { resolve(); };
                tx.onerror = function(e) { reject(e.target.error); };
            });
        });
    }
},
// 首次打开档案馆时把数据读进内存；之后列表/编辑直接用内存，写操作同时落库
archiveEnsureLoaded: function() {
    if (this._archiveLoaded) return Promise.resolve(this.archivePacks);
    if (this._archiveReady) return this._archiveReady;
    var self = this;
    this._archiveReady = this.archiveStore.loadAll().then(function(rows) {
        self.archivePacks = Array.isArray(rows) ? rows : [];
        self._archiveLoaded = true;
        return self.archivePacks;
    }).catch(function() {
        self.archivePacks = [];
        self._archiveLoaded = true;
        return self.archivePacks;
    });
    return this._archiveReady;
},


_chatsLoaded: false,

// 启动时把聊天记录从旧位置迁移到大仓库，并用大仓库里的数据刷新界面
_migrateChats: function() {
    var lsRaw = null;
    try { lsRaw = localStorage.getItem('pk_chats'); } catch (e) {}
    app.chatsStore.load().then(function(idbChats) {
        if (idbChats && Object.keys(idbChats).length > 0) {
            // 大仓库已有数据：以它为准（它比 localStorage 新），顺手清掉旧的 localStorage 版本
            app.chats = idbChats;
            if (lsRaw) { try { localStorage.removeItem('pk_chats'); } catch (e) {} }
        } else if (lsRaw) {
            // 第一次打开：把旧的 localStorage 记录搬进大仓库，搬成功后再删旧的
            try { app.chats = JSON.parse(lsRaw) || {}; } catch (e) { app.chats = {}; }
            app.chatsStore.save(app.chats).then(function() {
                try { localStorage.removeItem('pk_chats'); } catch (e) {}
            }).catch(function() {});
        } else {
            // 两边都没数据：保持空对象即可
        }
        // 关键：标记聊天记录已加载完毕，之后的 saveAll 才会真正写入大仓库
        app._chatsLoaded = true;
        try { app._cleanupProbeDebugBubbles(); } catch (e) {}
        app._afterChatsLoaded();
    });
},
// 一次性清理测试产生的调试灰条（缓存探测 / 历史压缩测试）；不动正常状态更新与聊天原文
_cleanupProbeDebugBubbles: function() {
    try { if (localStorage.getItem('pk_debug_bubble_cleanup_v1') === '1') return; } catch (e) {}
    var removed = 0;
    Object.keys(app.chats || {}).forEach(function(rid) {
        var list = app.chats[rid];
        if (!Array.isArray(list)) return;
        var kept = list.filter(function(m) {
            var isDebug = m && m.msgType === 'state_update' && m.content &&
                (m.content.debugType === 'cache_probe' || m.content.debugType === 'hist_compress');
            if (isDebug) removed++;
            return !isDebug;
        });
        if (kept.length !== list.length) app.chats[rid] = kept;
    });
    if (removed > 0) app.saveAll();
    try { localStorage.setItem('pk_debug_bubble_cleanup_v1', '1'); } catch (e) {}
    try { localStorage.removeItem('pk_cache_probe'); localStorage.removeItem('pk_cache_probe_nocache'); } catch (e) {}
},
_afterChatsLoaded: function() {
    try { app.updateHomeUI(); } catch (e) {}
    try { if (app.renderPocketChatList) app.renderPocketChatList(); } catch (e) {}
    // 如果打开网页时正停在某个聊天里（记录是异步加载的，刚进详情页时可能还空着），
    // 记录加载完后自动重新渲染当前聊天页，避免白屏
    try {
        if (app.activeRoleId && typeof app.openChat === 'function' && app.currentView !== 'home') {
            app.openChat(app.activeRoleId);
        }
    } catch (e) {}
},

// 一次性迁移：把瞬息旧的对话卡片（type=chat）转成持久化聊天记录
_migrateTracesChats: function() {
    try {
        if (localStorage.getItem('pk_tracesChatsMigrated') === '1') return;
        Object.keys(app.tracesData || {}).forEach(function(key) {
            var td = app.tracesData[key];
            if (!td || !Array.isArray(td.cards)) return;
            var roleId = key.replace(/^role_/, '');
            if (!app.tracesChats[roleId]) app.tracesChats[roleId] = [];
            // 只在该角色还没有持久化记录时迁移，避免重复
            if (app.tracesChats[roleId].length) return;
            var chatCards = td.cards.filter(function(c) { return c && c.type === 'chat' && Array.isArray(c.nodes); });
            chatCards.forEach(function(card) {
                card.nodes.forEach(function(n) {
                    if (n && (n.content || n.text)) {
                        app.tracesChats[roleId].push({ ts: card.timestamp || Date.now(), sender: (n.type === 'user' || n.role === 'me') ? 'me' : 'ai', text: n.content || n.text });
                    }
                });
            });
        });
        localStorage.setItem('pk_tracesChats', JSON.stringify(app.tracesChats));
        localStorage.setItem('pk_tracesMeta', JSON.stringify(app.tracesMeta));
        localStorage.setItem('pk_tracesChatsMigrated', '1');
    } catch (e) { console.warn('[迁移] 瞬息对话迁移失败', e); }
},

// 把瞬息里已有的文章卡片迁移到剧本 App（只跑一次，幂等）
_migrateArticleCards: function() {
    try {
        if (localStorage.getItem('pk_articleMigrated') === '1') return;
        var moved = 0;
        Object.keys(app.tracesData || {}).forEach(function(key) {
            var td = app.tracesData[key];
            if (!td || !Array.isArray(td.cards)) return;
            var articleCards = td.cards.filter(function(c) { return c && c.type === 'article'; });
            if (!articleCards.length) return;
            // 从 tracesData 里移除文章卡片
            td.cards = td.cards.filter(function(c) { return !(c && c.type === 'article'); });
            // 加到 scriptData
            var scriptKey = 'role_' + key.replace(/^role_/, '');
            if (!app.scriptData[scriptKey]) app.scriptData[scriptKey] = { stories: [] };
            if (!Array.isArray(app.scriptData[scriptKey].stories)) app.scriptData[scriptKey].stories = [];
            articleCards.forEach(function(c) {
                c.source = 'script';
                app.scriptData[scriptKey].stories.unshift(c);
                moved++;
            });
        });
        if (moved > 0) {
            localStorage.setItem('pk_script', JSON.stringify(app.scriptData));
            localStorage.setItem('pk_traces', JSON.stringify(app.tracesData));
        }
        localStorage.setItem('pk_articleMigrated', '1');
        console.log('[迁移] 文章卡片已迁移到剧本：' + moved + ' 张');
    } catch (e) { console.warn('[迁移] 文章卡片迁移失败', e); }
},

    characterEngineBackupKey: 'pk_characterEngine_backup_v1',
    characterEngineStorageKey: 'pk_characterEngine',

    _ceClone: function(value) {
        return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    },

    _ceStableId: function(roleId, source, index, content, timestamp) {
        var raw = String(roleId) + '|' + String(source) + '|' + String(index) + '|' + String(content || '') + '|' + String(timestamp || '');
        var hash = 2166136261;
        for (var i = 0; i < raw.length; i++) {
            hash ^= raw.charCodeAt(i);
            hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        }
        return 'ce_' + (hash >>> 0).toString(16);
    },

    _ceLooksLikePersonality: function(text) {
        return /(喜欢|讨厌|偏爱|爱好|认为|觉得|相信|坚持|原则|价值观|性格|倾向|习惯|通常|总是|从不|不喜欢|喜欢吃|喜欢喝|擅长)/.test(String(text || ''));
    },

    _ceLooksLikeEvent: function(text) {
        return /(曾经|以前|过去|那次|有一次|经历|发生|遇到|参加|去过|来到|搬到|毕业|工作过|住过|旅行|旅行过|认识了|失去|获得|完成了|做过|发生过)/.test(String(text || ''));
    },

    _ceMigrateViews: function(role, views, target) {
        (Array.isArray(views) ? views : []).forEach(function(view, index) {
            var text = String(view || '').trim();
            if (!text) return;
            // 只按确定性规则迁移：明确实际事件优先；明确稳定人格/价值观其次；其余原文进入 legacy，不猜测。
            if (app._ceLooksLikeEvent(text)) {
                target.longTermMemory.push({
                    id: app._ceStableId(role.id, 'memories.views.event', index, text, null),
                    content: text,
                    categories: ['character_experience'],
                    tags: [],
                    time: null,
                    importance: null,
                    relevance: [],
                    source: 'legacy_migration',
                    createdAt: null,
                    updatedAt: null
                });
            } else if (app._ceLooksLikePersonality(text)) {
                target.longTermMemory.push({
                    id: app._ceStableId(role.id, 'memories.views.pref', index, text, null),
                    content: text,
                    categories: ['preference'],
                    tags: [],
                    time: null,
                    importance: null,
                    relevance: [],
                    source: 'legacy_migration',
                    createdAt: null,
                    updatedAt: null
                });
            } else {
                target.meta.legacy.unclassifiedMemories.push({
                    source: 'role.memories.views',
                    index: index,
                    content: text
                });
            }
        });
    },

    _ceMigrateLogs: function(role, logs, target) {
        (Array.isArray(logs) ? logs : []).forEach(function(log, index) {
            var text = typeof log === 'string' ? log : String((log && (log.text || log.content)) || '');
            text = text.trim();
            if (!text) return;
            var timestamp = log && (log.timestamp || log.time || log.createdAt) || null;
            var unknownLogFields = {};
            if (log && typeof log === 'object' && !Array.isArray(log)) {
                Object.keys(log).forEach(function(key) {
                    if (['text', 'content', 'timestamp', 'time', 'createdAt'].indexOf(key) === -1) {
                        unknownLogFields[key] = app._ceClone(log[key]);
                    }
                });
            }
            if (Object.keys(unknownLogFields).length) {
                target.meta.legacy.unknownFields.logs = target.meta.legacy.unknownFields.logs || {};
                target.meta.legacy.unknownFields.logs[index] = unknownLogFields;
            }

            if (/互动心情|心情更新|情绪|烦恼|内心独白/.test(text)) {
                target.moodHistory.push({
                    id: app._ceStableId(role.id, 'logs.mood', index, text, timestamp),
                    mood: (role.state && role.state.mood) || '',
                    concern: (role.state && role.state.concern) || '',
                    time: timestamp,
                    source: 'legacy_migration'
                });
            } else if (/完成了目标|完成目标/.test(text)) {
                var goalText = text.replace(/^.*?(?:完成了目标|完成目标)[:：]?\s*/, '').trim() || text;
                var exists = target.goals.completed.some(function(g) { return g.content === goalText || g.content === text; });
                if (!exists) {
                    target.goals.completed.push({
                        id: app._ceStableId(role.id, 'logs.goal_completed', index, goalText, timestamp),
                        content: goalText,
                        completedAt: timestamp,
                        status: 'completed'
                    });
                }
            } else if (/生活事件|发生了|经历了|遇到|参加|搬到|毕业|旅行|工作|生日|事故|生病|获奖|离开|回来|搬家/.test(text)) {
                target.longTermMemory.push({
                    id: app._ceStableId(role.id, 'logs.event', index, text, timestamp),
                    content: text,
                    categories: ['character_experience'],
                    tags: [],
                    time: timestamp,
                    importance: null,
                    relevance: [],
                    source: 'legacy_migration',
                    createdAt: timestamp || null,
                    updatedAt: timestamp || null
                });
            } else {
                target.meta.legacy.unclassifiedLogs.push({
                    source: 'role.logs',
                    index: index,
                    content: text,
                    timestamp: timestamp
                });
            }
        });
    },

    _ceMigrateRole: function(role) {
        var memories = role.memories || {};
        var state = role.state || {};
        var friendSettings = role.friendSettings || {};
        var pocket = {
            moments: friendSettings.moments !== undefined ? this._ceClone(friendSettings.moments) : null,
            letters: friendSettings.letters !== undefined ? this._ceClone(friendSettings.letters) : null,
            canSendMessage: friendSettings.canSendMessage !== undefined ? this._ceClone(friendSettings.canSendMessage) : null,
            canSendImage: friendSettings.canSendImage !== undefined ? this._ceClone(friendSettings.canSendImage) : null,
            autoLifeUpdate: friendSettings.autoLifeUpdate !== undefined ? this._ceClone(friendSettings.autoLifeUpdate) : null,
            pinnedChat: friendSettings.pinnedChat !== undefined ? this._ceClone(friendSettings.pinnedChat) : null
        };
        var target = {
            id: role.id,
            profile: {
                name: role.name || '',
                avatar: role.avatar || '',
                realName: '',
                basicInfo: '',
                intro: '',
                tags: Array.isArray(role.tags) ? this._ceClone(role.tags) : []
            },
            personality: {
                raw: role.prompt || ''
            },
            // 独立的「说话风格」层：只管他怎么说话（称呼/口头禅/句式/语气/样例台词），不混进人格
            speechStyle: {
                raw: (role.speechStyle && role.speechStyle.raw) || ''
            },
            // 记忆容量档位：lite=普通角色（轻量内联）；large=大容量角色（压缩身份卡+盒子召回）
            memoryProfile: role.memoryProfile || 'lite',
            // 游戏档案库（卡面剧情/日卡身份/设定，平时沉睡，按需召回）
            gameArchive: Array.isArray(role.gameArchive) ? role.gameArchive : [],
            userPersona: {
                personaId: role.activePersonaId || null,
                relationshipToCharacter: role.relationship || null
            },
            worldview: {
                worldbookId: role.activeWorldbook || null
            },
            relationships: [],
            state: {
                mood: state.mood || '',
                innerThought: state.innerThought !== undefined ? state.innerThought : '',
                concern: state.concern || ''
            },
            moodHistory: [],
            goals: {
                active: [],
                completed: []
            },
            longTermMemory: [],
            meta: {
                createdAt: null,
                updatedAt: null,
                schemaVersion: 1,
                stats: this._ceClone(role.stats || {}),
                legacy: {
                    roleFields: {},
                    unclassifiedMemories: [],
                    unclassifiedLogs: [],
                    unknownFields: {}
                }
            },
            apps: {
                talky: { enabled: true }
            },
            settings: {
                pocket: pocket,
                behavior: {
                    proactiveMoments: friendSettings.moments !== undefined ? this._ceClone(friendSettings.moments) : null,
                    proactiveLetters: friendSettings.letters !== undefined ? this._ceClone(friendSettings.letters) : null,
                    proactiveMessage: friendSettings.canSendMessage !== undefined ? this._ceClone(friendSettings.canSendMessage) : null,
                    autoLifeUpdate: friendSettings.autoLifeUpdate !== undefined ? this._ceClone(friendSettings.autoLifeUpdate) : null,
                    proactivePhoneCall: friendSettings.phoneCall !== undefined ? this._ceClone(friendSettings.phoneCall) : null
                },
                voice: role.voice ? this._ceClone(role.voice) : { enabled: false, voiceId: '', frequency: 50 }
            }
        };

        // 旧 memories 中除正式三项以外的字段不得丢失。
        Object.keys(memories).forEach(function(key) {
            if (['experiences', 'habits', 'views'].indexOf(key) === -1) {
                target.meta.legacy.unknownFields.memories = target.meta.legacy.unknownFields.memories || {};
                target.meta.legacy.unknownFields.memories[key] = app._ceClone(memories[key]);
            }
        });
        // 旧 state 中除正式映射字段以外的字段不得丢失。
        Object.keys(state).forEach(function(key) {
            if (['mood', 'innerThought', 'concern', 'impression'].indexOf(key) === -1) {
                target.meta.legacy.unknownFields.state = target.meta.legacy.unknownFields.state || {};
                target.meta.legacy.unknownFields.state[key] = app._ceClone(state[key]);
            }
        });
        // friendSettings 只允许六个正式字段进入 settings.pocket，其余字段保存在 legacy。
        Object.keys(friendSettings).forEach(function(key) {
            if (['moments', 'letters', 'canSendMessage', 'canSendImage', 'autoLifeUpdate', 'pinnedChat', 'phoneCall'].indexOf(key) === -1) {
                target.meta.legacy.unknownFields.friendSettings = target.meta.legacy.unknownFields.friendSettings || {};
                target.meta.legacy.unknownFields.friendSettings[key] = app._ceClone(friendSettings[key]);
            }
        });

        (Array.isArray(memories.experiences) ? memories.experiences : []).forEach(function(item, index) {
            var text = String(item || '').trim();
            if (!text) return;
            target.longTermMemory.push({
                id: app._ceStableId(role.id, 'memories.experiences', index, text, null),
                content: text,
                categories: ['character_experience'],
                tags: [],
                time: null,
                importance: null,
                relevance: [],
                source: 'legacy_migration',
                createdAt: null,
                updatedAt: null
            });
        });

        this._ceMigrateViews(role, memories.views, target);

        (Array.isArray(role.goals) ? role.goals : []).forEach(function(goal, index) {
            var text = String(goal || '').trim();
            if (!text) return;
            target.goals.active.push({
                id: app._ceStableId(role.id, 'goals.active', index, text, null),
                content: text,
                status: 'active'
            });
        });
        (Array.isArray(role.completedGoals) ? role.completedGoals : []).forEach(function(goal, index) {
            var text = typeof goal === 'string' ? goal : String((goal && (goal.text || goal.content)) || '');
            text = text.trim();
            if (!text) return;
            var completedAt = goal && goal.completedAt || null;
            target.goals.completed.push({
                id: app._ceStableId(role.id, 'goals.completed', index, text, completedAt),
                content: text,
                completedAt: completedAt,
                status: 'completed'
            });
            if (goal && typeof goal === 'object' && !Array.isArray(goal)) {
                var unknownGoalFields = {};
                Object.keys(goal).forEach(function(key) {
                    if (['text', 'content', 'completedAt'].indexOf(key) === -1) unknownGoalFields[key] = app._ceClone(goal[key]);
                });
                if (Object.keys(unknownGoalFields).length) {
                    target.meta.legacy.unknownFields.completedGoals = target.meta.legacy.unknownFields.completedGoals || {};
                    target.meta.legacy.unknownFields.completedGoals[index] = unknownGoalFields;
                }
            }
        });

        this._ceMigrateLogs(role, role.logs, target);

        // 所有未被正式接收的 role 顶层字段统一原样保留。
        var knownFields = {
            id: true, name: true, avatar: true, tags: true, relationship: true, prompt: true,
            memories: true, state: true, goals: true, completedGoals: true, logs: true, stats: true,
            friendSettings: true, activePersonaId: true, activeWorldbook: true,
        };
        Object.keys(role).forEach(function(key) {
            if (!knownFields[key]) target.meta.legacy.roleFields[key] = app._ceClone(role[key]);
        });

        // letters 是 Mailbox 业务数据，不进入 Character Engine 正式核心字段；原值仅作为 legacy 保留。
        if (Object.prototype.hasOwnProperty.call(role, 'letters')) {
            target.meta.legacy.roleFields.letters = app._ceClone(role.letters);
        }

        return target;
    },

    _ceValidate: function(engine, sourceRoles) {
        if (!engine || engine.schemaVersion !== 1 || engine.migrationVersion !== 1 || !Array.isArray(engine.characters)) return { ok: false, reason: 'Character Engine 根结构无效' };
        if (!Array.isArray(sourceRoles) || engine.characters.length !== sourceRoles.length) return { ok: false, reason: '角色数量不一致' };
        var seen = {};
        for (var i = 0; i < sourceRoles.length; i++) {
            var source = sourceRoles[i], c = engine.characters[i];
            if (!c || c.id !== source.id || seen[c.id]) return { ok: false, reason: '角色 ID 不一致或重复' };
            seen[c.id] = true;
            if (!c.profile || c.profile.name !== (source.name || '') || c.profile.avatar !== (source.avatar || '') || !Object.prototype.hasOwnProperty.call(c.profile, 'realName') || !Object.prototype.hasOwnProperty.call(c.profile, 'basicInfo') || !Object.prototype.hasOwnProperty.call(c.profile, 'intro') || !Array.isArray(c.profile.tags)) return { ok: false, reason: '角色基础资料校验失败：' + source.id };
            if (!c.personality || c.personality.raw !== (source.prompt || '')) return { ok: false, reason: '角色人格结构校验失败：' + source.id };
            if (!c.userPersona || c.userPersona.personaId !== (source.activePersonaId || null) || c.userPersona.relationshipToCharacter !== (source.relationship || null)) return { ok: false, reason: '用户人设引用校验失败：' + source.id };
            if (!c.worldview || c.worldview.worldbookId !== (source.activeWorldbook || null)) return { ok: false, reason: '世界书引用校验失败：' + source.id };
            if (!Array.isArray(c.relationships) || !c.state || !Object.prototype.hasOwnProperty.call(c.state, 'innerThought') || !Array.isArray(c.moodHistory) || !c.goals || !Array.isArray(c.goals.active) || !Array.isArray(c.goals.completed) || !Array.isArray(c.longTermMemory) || !c.meta || c.meta.schemaVersion !== 1 || !Object.prototype.hasOwnProperty.call(c.meta, 'createdAt') || !Object.prototype.hasOwnProperty.call(c.meta, 'updatedAt') || !c.meta.legacy || !c.settings || !c.settings.pocket) return { ok: false, reason: 'Character Record 结构不完整：' + source.id };
            var pocketKeys = ['moments','letters','canSendMessage','canSendImage','autoLifeUpdate','pinnedChat'];
            for (var pk = 0; pk < pocketKeys.length; pk++) if (!Object.prototype.hasOwnProperty.call(c.settings.pocket, pocketKeys[pk])) return { ok: false, reason: 'Pocket 设置结构不完整：' + source.id };
        }
        return { ok: true };
    },

    _ceSnapshotLocalStorage: function() {
        var snapshot = { schemaVersion: 1, createdAt: Date.now(), entries: {} };
        for (var i = 0; i < localStorage.length; i++) {
            var key = localStorage.key(i);
            if (SECRET_LS_KEYS.indexOf(key) !== -1) continue; snapshot.entries[key] = redactSecretsInLsValue(key, localStorage.getItem(key));
        }
        return snapshot;
    },

    runCharacterEngineMigration: function() {
        try {
            var existing = null;
            var rawEngine = localStorage.getItem(this.characterEngineStorageKey);
            if (rawEngine) {
                try { existing = JSON.parse(rawEngine); } catch (e) { existing = null; }
            }
            // 已经是完整 v1：幂等退出，不重新迁移、不重新生成 ID、不覆盖现有 CE。
            if (existing && existing.schemaVersion === 1 && existing.migrationVersion === 1 && Array.isArray(existing.characters)) {
                app.characterEngine = existing;
                // 兼容已完成旧版 CE 的本地数据：只补缺失的设置分区，不覆盖已有设置。
                var changedSettings = false;
                existing.characters.forEach(function(c) {
                    if (!c) return;
                    if (!c.settings) { c.settings = {}; changedSettings = true; }
                    if (!c.settings.pocket) { c.settings.pocket = { moments: null, letters: null, canSendMessage: null, canSendImage: null, autoLifeUpdate: null, pinnedChat: null }; changedSettings = true; }
                    if (!c.settings.behavior) { c.settings.behavior = {}; changedSettings = true; }
                    if (!c.settings.voice) { c.settings.voice = { enabled: false, voiceId: '', frequency: 50 }; changedSettings = true; }
                    var r = (app.roles || []).find(function(x) { return String(x.id) === String(c.id); });
                    var fs = r && r.friendSettings || {};
                    var pairs = [['proactiveMoments','moments'],['proactiveLetters','letters'],['proactiveMessage','canSendMessage'],['autoLifeUpdate','autoLifeUpdate'],['proactivePhoneCall','phoneCall']];
                    pairs.forEach(function(pair) {
                        if (c.settings.behavior[pair[0]] !== undefined && c.settings.behavior[pair[0]] !== null) return;
                        var oldValue = c.settings.pocket[pair[1]];
                        if (oldValue === null || oldValue === undefined) oldValue = fs[pair[1]];
                        if (oldValue !== undefined) { c.settings.behavior[pair[0]] = oldValue === true; changedSettings = true; }
                    });
                    if ((!c.settings.voice || !Object.keys(c.settings.voice).length) && r && r.voice) { c.settings.voice = app._ceClone(r.voice); changedSettings = true; }
                    if (r && r.voice && c.settings.voice.voiceId === '' && r.voice.voiceId) { c.settings.voice.voiceId = r.voice.voiceId; changedSettings = true; }
                    if (r && r.voice && c.settings.voice.frequency === 50 && r.voice.frequency !== undefined) { c.settings.voice.frequency = r.voice.frequency; changedSettings = true; }
                    if (r && r.voice && c.settings.voice.enabled === true && r.voice.enabled === false) { c.settings.voice.enabled = false; changedSettings = true; }
                });
                if (changedSettings) {
                    existing.characters.forEach(function(c) { if (c && c.settings && c.settings.pocket) { ['moments','letters','canSendMessage','canSendImage','autoLifeUpdate','pinnedChat'].forEach(function(k) { if (c.settings.pocket[k] === undefined) c.settings.pocket[k] = null; }); } });
                    localStorage.setItem(this.characterEngineStorageKey, JSON.stringify(existing));
                    app.characterEngine = existing;
                }
                // 语音改为显式开关：旧版本的 enabled:true 是工厂种子值，并非用户主动开启。
                // 首次运行新版时统一关闭一次，需要语音的人再到设置里手动打开。
                if (!localStorage.getItem('pk_voiceOptInReset_v1')) {
                    var voiceReset = false;
                    existing.characters.forEach(function(c) {
                        if (c && c.settings && c.settings.voice && c.settings.voice.enabled === true) {
                            c.settings.voice.enabled = false; voiceReset = true;
                        }
                    });
                    if (voiceReset) localStorage.setItem(this.characterEngineStorageKey, JSON.stringify(existing));
                    localStorage.setItem('pk_voiceOptInReset_v1', '1');
                    app.characterEngine = existing;
                }
                return Promise.resolve({ migrated: false, alreadyComplete: true, settingsNormalized: changedSettings });
            }

            // 先建立一次不可覆盖的完整 localStorage 快照；失败则绝不开始迁移。
            if (!localStorage.getItem(this.characterEngineBackupKey)) {
                var snapshot = this._ceSnapshotLocalStorage();
                var snapshotText = JSON.stringify(snapshot);
                localStorage.setItem(this.characterEngineBackupKey, snapshotText);
                if (localStorage.getItem(this.characterEngineBackupKey) !== snapshotText) throw new Error('完整迁移快照写入后校验失败');
            }

            // 迁移源永远是当前业务数据 app.roles；第一阶段不让 CE 反向写入业务数据。
            var sourceRoles = this._ceClone(app.roles || []);
            var engine = {
                schemaVersion: 1,
                migrationVersion: 0,
                characters: sourceRoles.map(function(role) { return app._ceMigrateRole(role); })
            };

            // 先以“临时待提交状态”校验完整内容；migrationVersion=0 的对象绝不标记为完成。
            var firstValidation = this._ceValidate({ schemaVersion: 1, migrationVersion: 1, characters: engine.characters }, sourceRoles);
            if (!firstValidation.ok) throw new Error(firstValidation.reason);

            localStorage.setItem(this.characterEngineStorageKey, JSON.stringify(engine));
            var rereadRaw = localStorage.getItem(this.characterEngineStorageKey);
            if (!rereadRaw) throw new Error('Character Engine 写入后无法重新读取');
            var reread = JSON.parse(rereadRaw);
            var rereadValidation = this._ceValidate({ schemaVersion: 1, migrationVersion: 1, characters: reread.characters }, sourceRoles);
            if (!rereadValidation.ok) throw new Error(rereadValidation.reason);

            // 只有迁移、校验、写入、重新读取、再次校验全部通过后，才提交 migrationVersion=1。
            reread.migrationVersion = 1;
            localStorage.setItem(this.characterEngineStorageKey, JSON.stringify(reread));
            var finalRaw = localStorage.getItem(this.characterEngineStorageKey);
            if (!finalRaw) throw new Error('Character Engine 最终数据无法读取');
            var finalEngine = JSON.parse(finalRaw);
            var finalValidation = this._ceValidate(finalEngine, sourceRoles);
            if (!finalValidation.ok) throw new Error(finalValidation.reason);

            app.characterEngine = finalEngine;
            return Promise.resolve({ migrated: true, alreadyComplete: false });
        } catch (e) {
            console.error('Character Engine v1.0 迁移失败，旧系统保持原样：', e);
            return Promise.resolve({ migrated: false, failed: true, error: e });
        }
    },

    // 只从已完成的 Character Engine v1 数据读取角色核心资料。
    // 不回写 app.roles，不同步，不创建/迁移任何数据。
    _ceGetCharacter: function(roleId) {
        var engine = this.characterEngine;
        if (!engine || engine.schemaVersion !== 1 || engine.migrationVersion !== 1 || !Array.isArray(engine.characters)) return null;
        for (var i = 0; i < engine.characters.length; i++) {
            if (engine.characters[i] && String(engine.characters[i].id) === String(roleId)) return engine.characters[i];
        }
        return null;
    },
    _ceGetPocketValue: function(role, key, defaultValue) {
        if (!role) return defaultValue;
        var c = this._ceGetCharacter(role.id);
        if (c && c.settings && c.settings.pocket && c.settings.pocket[key] !== null && c.settings.pocket[key] !== undefined) return c.settings.pocket[key];
        var legacy = role.friendSettings || {};
        return legacy[key] !== undefined ? legacy[key] : defaultValue;
    },

    _ceWritePocketValue: function(roleId, key, value) {
        return this._ceWriteCharacter(roleId, function(c) {
            c.settings = c.settings || {};
            c.settings.pocket = c.settings.pocket || {};
            c.settings.pocket[key] = value;
        });
    },

    _ceGetBehaviorValue: function(role, key) {
        if (!role) return false;
        var c = this._ceGetCharacter(role.id);
        var behavior = c && c.settings && c.settings.behavior;
        if (behavior && Object.prototype.hasOwnProperty.call(behavior, key) && behavior[key] !== null && behavior[key] !== undefined) return behavior[key] === true;
        var map = { proactiveMoments: 'moments', proactiveLetters: 'letters', proactiveMessage: 'canSendMessage', autoLifeUpdate: 'autoLifeUpdate', proactivePhoneCall: 'phoneCall' };
        var pocketKey = map[key];
        if (pocketKey && c && c.settings && c.settings.pocket && c.settings.pocket[pocketKey] !== null && c.settings.pocket[pocketKey] !== undefined) return c.settings.pocket[pocketKey] === true;
        var legacy = role.friendSettings || {};
        if (pocketKey && legacy[pocketKey] !== undefined) return legacy[pocketKey] === true;
        return key === 'autoLifeUpdate' || key === 'proactivePhoneCall' ? false : true;
    },

    _ceWriteBehaviorValue: function(roleId, key, value) {
        return this._ceWriteCharacter(roleId, function(c) {
            c.settings = c.settings || {};
            c.settings.behavior = c.settings.behavior || {};
            c.settings.behavior[key] = value === true;
        });
    },

    // 互动频率是“最低间隔”，不替代原有触发条件、AI判断或每日去重。
    _ceGetBehaviorFrequency: function(role, key) {
        var defaults = { proactiveMessageMinDays: 3, proactiveMomentsMinDays: 3, proactiveLettersMinDays: 3, autoLifeUpdateMinDays: 1, proactivePhoneCallMinDays: 1 };
        var fallback = Object.prototype.hasOwnProperty.call(defaults, key) ? defaults[key] : 3;
        var c = role ? this._ceGetCharacter(role.id) : null;
        var behavior = c && c.settings && c.settings.behavior;
        var value = behavior && behavior[key] !== undefined && behavior[key] !== null ? Number(behavior[key]) : fallback;
        if (!isFinite(value)) value = fallback;
        return Math.max(1, Math.min(14, Math.round(value)));
    },

    _ceWriteBehaviorFrequency: function(roleId, key, value) {
        var allowed = ['proactiveMessageMinDays', 'proactiveMomentsMinDays', 'proactiveLettersMinDays', 'autoLifeUpdateMinDays', 'proactivePhoneCallMinDays'];
        if (allowed.indexOf(key) === -1) return null;
        var n = Number(value);
        if (!isFinite(n)) n = 3;
        n = Math.max(1, Math.min(14, Math.round(n)));
        return this._ceWriteCharacter(roleId, function(c) {
            c.settings = c.settings || {};
            c.settings.behavior = c.settings.behavior || {};
            c.settings.behavior[key] = n;
        });
    },

    _ceNow: function() {
        return Date.now();
    },

    _ceToTimestamp: function(value) {
        if (value === null || value === undefined || value === '') return null;
        var time;
        if (typeof value === 'number') {
            time = value;
        } else if (typeof value === 'string' && /^\d{10,13}$/.test(value.trim())) {
            time = Number(value.trim());
            if (value.trim().length === 10) time *= 1000;
        } else {
            time = new Date(value).getTime();
        }
        return isFinite(time) ? time : null;
    },

    _ceLocalDayKey: function(value) {
        var time = value === undefined ? this._ceNow() : this._ceToTimestamp(value);
        if (time === null) return '';
        return new Date(time).toDateString();
    },

    // 完整经过的 24 小时天数，不等同于跨过的本地日历日期数。
    _ceElapsedDays: function(value, nowMs) {
        var time = this._ceToTimestamp(value);
        if (time === null) return null;
        var now = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : this._ceNow();
        return Math.max(0, Math.floor((now - time) / 86400000));
    },

    _ceHasElapsedDays: function(value, days, nowMs) {
        var elapsed = this._ceElapsedDays(value, nowMs);
        if (elapsed === null) return null;
        var minimum = Number(days);
        if (!isFinite(minimum)) minimum = 0;
        return elapsed >= Math.max(0, minimum);
    },

    _ceDaysSinceDate: function(value) {
        // 兼容现有调用点；统一委托给公共完整天数算法。
        return this._ceElapsedDays(value);
    },

    _ceGetVoice: function(role) {
        var c = role ? this._ceGetCharacter(role.id) : null;
        var canonical = c && c.settings && c.settings.voice;
        var legacy = role && role.voice ? role.voice : {};
        return {
            enabled: canonical && canonical.enabled !== undefined ? canonical.enabled === true : (legacy.enabled !== undefined ? legacy.enabled === true : false),
            voiceId: canonical && canonical.voiceId !== undefined ? (canonical.voiceId || '') : (legacy.voiceId || ''),
            frequency: canonical && canonical.frequency !== undefined ? canonical.frequency : (legacy.frequency !== undefined ? legacy.frequency : 50)
        };
    },

    _ceWriteVoice: function(roleId, patch) {
        return this._ceWriteCharacter(roleId, function(c) {
            c.settings = c.settings || {};
            c.settings.voice = c.settings.voice || { enabled: false, voiceId: '', frequency: 50 };
            Object.keys(patch || {}).forEach(function(key) {
                if (key === 'enabled') c.settings.voice.enabled = patch[key] === true;
                else if (key === 'voiceId') c.settings.voice.voiceId = String(patch[key] || '');
                else if (key === 'frequency') {
                    var n = Number(patch[key]);
                    if (!isFinite(n)) n = 50;
                    c.settings.voice.frequency = Math.max(0, Math.min(100, Math.round(n)));
                }
            });
        });
    },

    _ceIsTalkyFriend: function(role) {
        var roleId = role && role.id !== undefined ? role.id : role;
        var c = this._ceGetCharacter(roleId);
        if (c) {
            if (c.apps && c.apps.talky && c.apps.talky.enabled !== undefined) return c.apps.talky.enabled === true;
            return true;
        }
        // CE里找不到时，检查app.roles里有没有这个角色（兼容未迁移到CE的角色）
        var r = app.roles.find(function(x) { return String(x.id) === String(roleId); });
        if (r) return true;
        return false;
    },

    _ceSetTalkyEnabled: function(role, enabled) {
        var roleId = role && role.id !== undefined ? role.id : role;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.apps) c.apps = {};
            if (!c.apps.talky) c.apps.talky = {};
            c.apps.talky.enabled = enabled === true;
        });
    },

    _ceStateTrackMsg: function(roleId) {
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.meta) c.meta = {};
            if (!c.meta.stateTracking) c.meta.stateTracking = { messagesSinceLastEvaluation: 0, lastEvaluationAt: null, lastStateChangeAt: null };
            c.meta.stateTracking.messagesSinceLastEvaluation = (c.meta.stateTracking.messagesSinceLastEvaluation || 0) + 1;
        });
    },

    _ceShouldEvaluateState: function(roleId) {
        var c = this._ceGetCharacter(roleId);
        if (!c || !c.meta || !c.meta.stateTracking) return false;
        var count = c.meta.stateTracking.messagesSinceLastEvaluation || 0;
        // 还没有任何心情基线时，聊满 6 个来回就先建立一次；之后每 18 个来回评估一次（控制花费）
        var hasBaseline = !!(c.state && c.state.mood);
        var threshold = hasBaseline ? 18 : 6;
        return count >= threshold;
    },

    _promptSaveMilestone: function(roleId, content, category) {
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        if (!role) return;
        var _self = this;
        app.showModal('要记住这段吗？', content, '记下来', function() {
            _self._ceRuntimeAddLongTermMemory(roleId, content, category, 'state_evaluation', { importance: 80 });
            app._ceRuntimeConsolidateMemory(roleId);
            app.showModal('已记住', '这段已存入长期记忆', '好的');
        });
    },

    _ceEvaluateState: async function(roleId, customContext, origin) {
        var c = this._ceGetCharacter(roleId);
        if (!c) return;
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        if (!role) return;
        var recentMsgs;
        if (customContext) {
            recentMsgs = customContext;
        } else if (origin === 'traces') {
            // 瞬息：读线下面对面对话（生活线与 Pocket 共享同一份状态）
            var tmsgs = (app.tracesChats && app.tracesChats[roleId]) || [];
            var tname = (this._ceName && this._ceName(roleId)) || role.name || '角色';
            recentMsgs = tmsgs.slice(-30).map(function(m) {
                if (m.sender === 'me' || m.sender === 'user') return '用户：' + (m.text || '');
                if (m.sender === 'ai') return tname + '：' + (m.text || '');
                return '';
            }).filter(function(line) { return !!String(line || '').trim(); }).join('\n');
        } else {
            var msgs = app.chats[roleId] || [];
            recentMsgs = msgs.filter(function(m) { return !app._isHistDebugBubble(m); }).slice(-30).map(function(m) {
                var eventText = app._formatStructuredChatEventForAI(m);
                if (eventText) return eventText;
                var sender = m.sender || (m.type === 'user' ? '用户' : c.profile.name);
                var text = m.content ? (m.content.text || '') : (m.text || '');
                return sender + '：' + text;
            }).filter(function(line) { return !!String(line || '').trim(); }).join('\n');
        }
        var currentState = c.state || {};
        var hasBaseline = !!(currentState.mood);
        var currentAff = this._ceEnsureAffection(roleId) || { score: 25 };
        var baselineRule = hasBaseline ? '' : '\n\n【首次建立基线，重要】当前还没有任何心情记录。请根据角色人格设定与目前的聊天，给出一个符合角色当下状态的合理初始状态（mood/concern/innerThought 三项都要填，concern 没有就写一个轻微的牵挂或"暂无明显烦恼"，不要留空），并返回 changed:true。这是建立基线，不是强行制造变化，也不要写得太夸张。';
        var sysPrompt = '你现在不是在与用户聊天。你正在执行角色状态维护任务。请根据：1.当前角色状态 2.最近一段真实聊天 3.角色人格设定 4.角色与用户关系，判断角色当前状态是否发生了"值得记录的明显变化"，并判断最近的聊天里是否出现了"值得长期记住的重要节点"，以及你们之间的感情浓度是否发生了变化。\n\n【状态判断规则】\n1.不要因为普通聊天强行改变心情 2.不要为了数据丰富制造变化 3.小幅度短暂波动不记录 4.不要把临时情绪认定为长期事实 5.不要修改人格 6.不要创造不存在的事件 7.如果当前状态仍然合理，返回changed:false 8.只有确实明显变化才更新。优先保持原状态。' + baselineRule + '\n\n【重要节点判断规则】\n1.只有"约定 / 承诺 / 重要事件 / 关系变化 / 一起经历的事"才算重要节点 2.普通寒暄、日常闲聊不算 3.最多提取 1 条 4.没有就返回 hasMilestone:false\n\n【感情浓度判断规则】1.感情浓度是慢变量，只在最近互动确实更亲近/更疏远时才变化，普通寒暄给0。2.温暖、被关心、亲密相处、和好、一起经历好事 → 小的正值（一般+1到+3）；争吵、冷淡、被伤害、误会、关系恶化 → 负值（一般-1到-3）。只有确认关系、重大亲近或严重决裂这种大事，才允许到±5。3.只根据真实发生的互动，不要因为"想让关系进展"就加分。4.普通一次变化幅度不超过±3，大事不超过±5。\n\n【压力判断】再给一个角色此刻的"压力/焦虑"值 stress（0-100整数）：平静放松约20-35，有点心事约40-60，明显焦虑/紧绷才65以上。没有明显变化就维持在30左右。\n\n只返回JSON：{"changed":true/false,"mood":"...","concern":"...","innerThought":"...","reason":"...","hasMilestone":true/false,"milestoneContent":"...","milestoneCategory":"important_event"或"promise"或"goal_event"或"relationship_event","bondDelta":0,"bondReason":"...","stress":30}';
        var userPrompt = '当前状态：心情=' + (currentState.mood || '无') + '，状态=' + (currentState.concern || '无') + '，内心独白=' + (currentState.innerThought || '无') + '\n当前感情浓度：' + (currentAff.score || 0) + '/100（' + this._ceAffectionLabel(roleId) + '）\n\n最近聊天：\n' + recentMsgs;
        try {
            var cfg = app.config;
            if (!cfg || !cfg.key || !cfg.url) { this._ceResetStateCounter(roleId); return; }
            var res = await app.requestTextAPI(cfg, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
                body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userPrompt }], temperature: 0.3 })
            });
            var data = await res.json();
            try { app._recordRequestLog({ ts: Date.now(), roleId: roleId, scene: 'state_eval', callType: 'state_eval', segmentChars: { system: sysPrompt.length, user: userPrompt.length }, refItems: [], cache: false, usage: data && data.usage ? data.usage : undefined }); } catch (logErr) {}
            var content = data.choices[0].message.content;
            var jsonMatch = content.match(/\{[\s\S]*\}/);
            if (!jsonMatch) { this._ceResetStateCounter(roleId); return; }
            var result = JSON.parse(jsonMatch[0]);
            
            // === 先处理重要节点（无论 changed 与否都要判断）===
            if (result.hasMilestone === true && result.milestoneContent && result.milestoneContent.trim()) {
                var _self = this;
                setTimeout(function() {
                    _self._promptSaveMilestone(roleId, result.milestoneContent.trim(), result.milestoneCategory || 'important_event');
                }, 500);
            }

            // === 感情浓度变化（独立于心情 changed，单独处理；前任阶段冻结自动升降）===
            var _curLabel = this._ceAffectionLabel(roleId);
            if (!this._ceIsExStage(_curLabel)) {
                var _bondDelta = parseInt(result.bondDelta, 10);
                if (isFinite(_bondDelta) && _bondDelta !== 0) {
                    this._ceApplyAffectionDelta(roleId, _bondDelta, result.bondReason || '');
                }
            }
            // 压力（自动评估，不覆盖手动值）
            var _stress = parseInt(result.stress, 10);
            if (isFinite(_stress)) this._ceAutoSetVital(roleId, 'stress', _stress);

            // 首次建立基线：即使模型漏返回 changed:true，只要它给了 mood，就当作首次写入
            var forceBaseline = !hasBaseline && !!result.mood && String(result.mood).trim();
            if (result.changed !== true && !forceBaseline) { this._ceResetStateCounter(roleId); return; }
            // 程序层二次判断：状态真的变了才写历史
            var oldMood = currentState.mood || '';
            var newMood = result.mood || oldMood;
            var oldConcern = currentState.concern || '';
            var newConcern = result.concern || oldConcern;
            var oldInner = currentState.innerThought || '';
            var newInner = result.innerThought || oldInner;
            if (newMood === oldMood && newConcern === oldConcern && newInner === oldInner) {
                this._ceResetStateCounter(roleId);
                return;
            }
            // 更新状态 + 写历史
            var self = this;
            this._ceWriteCharacter(roleId, function(ch) {
                if (!ch.state) ch.state = {};
                ch.state.mood = newMood;
                ch.state.concern = newConcern;
                ch.state.innerThought = newInner;
                if (!Array.isArray(ch.moodHistory)) ch.moodHistory = [];
                ch.moodHistory.push({
                    id: 'mood_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                    mood: newMood,
                    concern: newConcern,
                    innerThought: newInner,
                    previousState: { mood: oldMood, concern: oldConcern, innerThought: oldInner },
                    reason: result.reason || '',
                    time: Date.now(),
                    source: 'state_evaluation'
                });
                if (ch.moodHistory.length > 200) ch.moodHistory.splice(0, ch.moodHistory.length - 200);
                if (!ch.meta) ch.meta = {};
                if (!ch.meta.stateTracking) ch.meta.stateTracking = { messagesSinceLastEvaluation: 0, lastEvaluationAt: null, lastStateChangeAt: null };
                ch.meta.stateTracking.messagesSinceLastEvaluation = 0;
                ch.meta.stateTracking.lastEvaluationAt = Date.now();
                ch.meta.stateTracking.lastStateChangeAt = Date.now();
            });
            // 在聊天里插入状态更新提示（瞬息为线下面对面，不插气泡，静默更新）
            if (origin === 'traces') {
                app.saveAll();
            } else {
                if (!app.chats[roleId]) app.chats[roleId] = [];
                app.chats[roleId].push({
                    type: 'system',
                    msgType: 'state_update',
                    content: { text: '心情变化：' + oldMood + ' → ' + newMood, oldMood: oldMood, newMood: newMood },
                    ts: Date.now()
                });
                app.saveAll();
                if (app.activeRoleId == roleId && app.currentView === 'chat-detail-view') {
                    app.renderChatMessages();
                }
            }
            if (typeof app.caRefreshStateIfVisible === 'function') app.caRefreshStateIfVisible(roleId);
            // 生理指标页若正打开，实时刷新
            if (document.getElementById('vitals-overlay') && document.getElementById('vitals-overlay').style.display === 'block' && String(app.vitalsRoleId) === String(roleId)) {
                try { app.renderVitals(); } catch (e) {}
            }
        } catch(e) {
            console.warn('状态评估失败', e);
            this._ceResetStateCounter(roleId);
        }
    },

    _ceResetStateCounter: function(roleId) {
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.meta) c.meta = {};
            if (!c.meta.stateTracking) c.meta.stateTracking = { messagesSinceLastEvaluation: 0, lastEvaluationAt: null, lastStateChangeAt: null };
            c.meta.stateTracking.messagesSinceLastEvaluation = 0;
            c.meta.stateTracking.lastEvaluationAt = Date.now();
        });
    },

    _ceName: function(role) { var rid = (role && role.id !== undefined) ? role.id : role; var c = this._ceGetCharacter(rid); return c && c.profile ? (c.profile.name || '') : ''; },
    _ceAvatar: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.profile ? (c.profile.avatar || '') : ''; },
    _ceTags: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.profile && Array.isArray(c.profile.tags) ? c.profile.tags : []; },
    _cePrompt: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.personality ? (c.personality.raw || '') : ''; },
    _ceUserPersona: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.userPersona ? c.userPersona : null; },
    _ceRelationshipToCharacter: function(role) { var p = this._ceUserPersona(role); return p ? (p.relationshipToCharacter || '') : ''; },
    _ceWorldbookId: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.worldview ? (c.worldview.worldbookId || '') : ''; },
    _ceState: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.state ? c.state : null; },
    _ceGoals: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.goals && Array.isArray(c.goals.active) ? c.goals.active : []; },
    _ceCompletedGoals: function(role) { var c = this._ceGetCharacter(role && role.id); return c && c.goals && Array.isArray(c.goals.completed) ? c.goals.completed : []; },
    _ceLongTermMemory: function(role) { var c = this._ceGetCharacter(role && role.id); return c && Array.isArray(c.longTermMemory) ? c.longTermMemory.filter(function(m) { return m && m.reviewStatus !== 'pending_add'; }) : []; },
    _ceMoodHistory: function(role) { var c = this._ceGetCharacter(role && role.id); return c && Array.isArray(c.moodHistory) ? c.moodHistory : []; },
    _ceRelationships: function(role) { var c = this._ceGetCharacter(role && role.id); return c && Array.isArray(c.relationships) ? c.relationships : []; },

    // 第三阶段运行时统一出口：只允许 Runtime → Character Engine → pk_characterEngine。
    // 不读取/写回 app.roles 的 CE 核心字段，不碰 Pocket/瞬息/Mailbox 数据源。
    _ceRuntimeNormalizeMemoryText: function(text) {
        return String(text || '').trim().replace(/[\s\u3000]+/g, ' ').replace(/[。！？!?；;，,、]+$/g, '');
    },

    _ceRuntimeTokens: function(text) {
        var clean = this._ceRuntimeNormalizeMemoryText(text);
        if (!clean) return [];
        var parts = clean.split(/[\s\u3000，,。！？!?；;：:、（）()「」『』“”\[\]{}]+/).filter(function(x) { return x.length > 0; });
        if (parts.length <= 1 && clean.length > 4) {
            for (var i = 0; i < clean.length - 1; i++) parts.push(clean.substr(i, 2));
        }
        return parts;
    },

    _ceRuntimeSimilarity: function(a, b) {
        var aa = this._ceRuntimeTokens(a), bb = this._ceRuntimeTokens(b);
        if (!aa.length || !bb.length) return 0;
        var setA = {}, setB = {}, inter = 0;
        aa.forEach(function(x) { setA[x] = true; });
        bb.forEach(function(x) { setB[x] = true; });
        Object.keys(setA).forEach(function(x) { if (setB[x]) inter++; });
        return inter / (Object.keys(setA).length + Object.keys(setB).length - inter || 1);
    },

    _ceRuntimeImportance: function(category, text) {
        var t = this._ceRuntimeNormalizeMemoryText(text);
        var score = 40;
        if (category === 'user_related_fact') score = 65;
        else if (category === 'preference') score = 55;
        else if (category === 'relationship_event') score = 80;
        else if (category === 'promise') score = 80;
        else if (category === 'goal_event') score = 75;
        else if (category === 'character_experience') score = 65;
        else if (category === 'important_event') score = 80;
        if (/(生日|纪念日|住在|搬到|毕业|工作|辞职|入职|旅行|出国|考试|手术|获奖|失去|离开|回来|订婚|结婚|分手|承诺|约定|目标|计划|下个月|明年|长期)/.test(t)) score += 10;
        if (t.length < 6) score -= 15;
        return Math.max(20, Math.min(100, score));
    },

    _ceRuntimeRelevance: function(category, text) {
        var tags = [category];
        var t = this._ceRuntimeNormalizeMemoryText(text);
        if (/(喜欢|爱吃|爱喝|偏好|讨厌|不喜欢)/.test(t)) tags.push('preference');
        if (/(我|我的|自己|本人)/.test(t)) tags.push('user');
        if (/(你们|我们|和你|跟你|对你|关系)/.test(t)) tags.push('relationship');
        if (/(目标|计划|打算|准备|想要)/.test(t)) tags.push('goal');
        if (/(工作|学校|毕业|旅行|住|搬|生日|家人|朋友)/.test(t)) tags.push('life');
        return Array.from(new Set(tags));
    },

    // Goals 的正式运行时写入统一经过这里：只写 Character Engine，不经 app.roles。
    _ceRuntimeAddGoal: function(roleId, goal, source) {
        if (!goal) return null;
        var candidate = (typeof goal === 'object' && !Array.isArray(goal))
            ? this._ceClone(goal)
            : { content: String(goal || '') };
        var content = String(candidate.content != null ? candidate.content : candidate.text || '').trim();
        if (!content) return null;
        candidate.content = content;
        delete candidate.text;
        if (!candidate.id) candidate.id = 'ce_goal_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
        candidate.status = 'active';
        var result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.goals) c.goals = { active: [], completed: [] };
            if (!Array.isArray(c.goals.active)) c.goals.active = [];
            if (!Array.isArray(c.goals.completed)) c.goals.completed = [];
            var normalized = app._ceRuntimeNormalizeMemoryText(content);
            var existing = c.goals.active.find(function(g) {
                var text = g && typeof g === 'object' ? (g.content || g.text || '') : g;
                return app._ceRuntimeNormalizeMemoryText(text) === normalized;
            });
            if (existing) {
                result = existing;
                return;
            }
            c.goals.active.push(candidate);
            result = candidate;
        });
        return result;
    },

    _ceRuntimeUpdateGoal: function(roleId, goalRef, patch) {
        if (!patch || typeof patch !== 'object') return null;
        var result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.goals || !Array.isArray(c.goals.active)) return;
            var index = -1;
            if (typeof goalRef === 'number' && goalRef >= 0 && goalRef < c.goals.active.length) {
                index = goalRef;
            } else {
                index = c.goals.active.findIndex(function(g) {
                    return g && typeof g === 'object' && g.id === goalRef;
                });
            }
            if (index < 0 || !c.goals.active[index]) return;
            var target = c.goals.active[index];
            Object.keys(patch).forEach(function(key) {
                if (key === 'id' || key === 'status' || key === 'completedAt') return;
                if (patch[key] !== undefined) target[key] = patch[key];
            });
            target.status = 'active';
            result = target;
        });
        return result;
    },

    _ceRuntimeCompleteGoal: function(roleId, goalRef) {
        var completed = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.goals) c.goals = { active: [], completed: [] };
            if (!Array.isArray(c.goals.active)) c.goals.active = [];
            if (!Array.isArray(c.goals.completed)) c.goals.completed = [];
            var index = -1;
            if (typeof goalRef === 'number' && goalRef >= 0 && goalRef < c.goals.active.length) {
                index = goalRef;
            } else {
                index = c.goals.active.findIndex(function(g) {
                    return g && typeof g === 'object' && g.id === goalRef;
                });
            }
            if (index < 0) return;
            var target = c.goals.active[index];
            if (!target) return;
            var completedGoal = (typeof target === 'object' && !Array.isArray(target))
                ? app._ceClone(target)
                : { content: String(target || '') };
            var goalText = String(completedGoal.content || completedGoal.text || '').trim();
            if (!goalText) return;
            delete completedGoal.text;
            completedGoal.id = completedGoal.id || ('ce_goal_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6));
            completedGoal.content = goalText;
            completedGoal.completedAt = Date.now();
            completedGoal.status = 'completed';
            c.goals.active.splice(index, 1);
            c.goals.completed.push(completedGoal);
            completed = completedGoal;
        });
        if (!completed) return null;
        this._ceRuntimeAddLongTermMemory(roleId, '完成了目标：' + completed.content, 'goal_event', 'goal_runtime');
        this._ceRuntimeConsolidateMemory(roleId);
        return completed;
    },

    _ceRuntimeAddLongTermMemory: function(roleId, content, category, source, options) {
        var text = this._ceRuntimeNormalizeMemoryText(content);
        if (!text || !category) return null;
        var importance = options && options.importance != null ? options.importance : this._ceRuntimeImportance(category, text);
        if (importance < 50) return null;
        var relevance = options && Array.isArray(options.relevance) ? options.relevance.slice() : this._ceRuntimeRelevance(category, text);
        var result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!Array.isArray(c.longTermMemory)) c.longTermMemory = [];
            var now = Date.now();
            var best = null, bestScore = 0;
            for (var i = 0; i < c.longTermMemory.length; i++) {
                var m = c.longTermMemory[i];
                if (!m || !Array.isArray(m.categories) || m.categories.indexOf(category) === -1) continue;
                if (source !== 'manual' && (m.reviewStatus || app._ceMemoryIsProtected(m))) {
                    if (app._ceRuntimeNormalizeMemoryText(m.content) === text) { result = m; return; }
                    continue;
                }
                var sim = app._ceRuntimeSimilarity(m.content || '', text);
                if (app._ceRuntimeNormalizeMemoryText(m.content) === text) sim = 1;
                if (sim > bestScore) { bestScore = sim; best = m; }
            }
            if (best && bestScore >= 0.72) {
                best.content = text;
                best.importance = Math.max(Number(best.importance) || 0, importance);
                best.relevance = Array.from(new Set((Array.isArray(best.relevance) ? best.relevance : []).concat(relevance)));
                best.source = best.source || source;
                best.updatedAt = now;
                if (best.time == null) best.time = now;
                result = best;
                return;
            }
            var memory = {
                id: 'ce_rt_mem_' + now + '_' + Math.random().toString(36).substr(2, 6),
                content: text,
                categories: [category],
                tags: [],
                time: now,
                importance: importance,
                relevance: relevance,
                source: source || 'runtime',
                protected: source === 'manual',
                createdAt: now,
                updatedAt: now
            };
            c.longTermMemory.push(memory);
            result = memory;
        });
        return result;
    },

    _ceRuntimeRecordMood: function(roleId, source, previousState, currentState) {
        var prev = previousState || {}, cur = currentState || {};
        if (prev.mood === cur.mood && prev.concern === cur.concern && prev.innerThought === cur.innerThought) return false;
        var written = false;
        this._ceWriteCharacter(roleId, function(c) {
            if (!Array.isArray(c.moodHistory)) c.moodHistory = [];
            var last = c.moodHistory[c.moodHistory.length - 1];
            if (last && last.source === source && last.mood === (c.state.mood || '') && last.concern === (c.state.concern || '')) return;
            c.moodHistory.push({
                id: 'ce_mood_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                mood: c.state.mood || '',
                concern: c.state.concern || '',
                time: Date.now(),
                source: source || 'runtime'
            });
            written = true;
        });
        return written;
    },

    _ceRuntimeUpdateState: function(roleId, patch, source) {
        var beforeChar = this._ceGetCharacter(roleId);
        if (!beforeChar) return false;
        var before = Object.assign({ mood: '', innerThought: '', concern: '' }, beforeChar.state || {});
        var changed = false;
        var ok = this._ceWriteCharacter(roleId, function(c) {
            if (!c.state) c.state = { mood: '', innerThought: '', concern: '' };
            ['mood', 'innerThought', 'concern'].forEach(function(field) {
                if (patch && Object.prototype.hasOwnProperty.call(patch, field) && patch[field] !== undefined && patch[field] !== null) {
                    var value = String(patch[field]);
                    if (field === 'concern' && value === '无') value = '';
                    if (c.state[field] !== value) { c.state[field] = value; changed = true; }
                }
            });
        });
        if (!ok || !changed) return !!ok;
        var after = this._ceGetCharacter(roleId);
        if (after) this._ceRuntimeRecordMood(roleId, source || 'runtime', before, after.state || {});
        if (typeof this.caRefreshStateIfVisible === 'function') this.caRefreshStateIfVisible(roleId);
        return true;
    },

    // 只从“用户明确陈述”的 Pocket 文本中提取少量高置信事实；普通聊天直接忽略。
    _ceRuntimeExtractUserFacts: function(text) {
        var t = String(text || '').trim();
        if (!t || t.length < 4 || t.length > 100) return [];
        var facts = [];
        var patterns = [
            { re: /^(?:我叫|我的名字是|我是)\s*(.{1,30})$/, category: 'user_related_fact' },
            { re: /^(?:我住在|我现在住在|我住的地方是)\s*(.{1,40})$/, category: 'user_related_fact' },
            { re: /^(?:我在|我目前在)\s*(.{1,40}?)(?:工作|上班|上学|读书)$/, category: 'user_related_fact' },
            { re: /^(?:我喜欢|我很喜欢|我最喜欢)\s*(.{1,40})$/, category: 'preference' },
            { re: /^(?:我不喜欢|我讨厌|我很讨厌)\s*(.{1,40})$/, category: 'preference' },
            { re: /^(?:我的生日是|我生日是)\s*(.{1,30})$/, category: 'user_related_fact' },
            { re: /^(?:我下个月要去|我明年要去|我准备去|我打算去)\s*(.{1,40})$/, category: 'user_related_fact' }
        ];
        for (var i = 0; i < patterns.length; i++) {
            var m = t.match(patterns[i].re);
            if (m) { facts.push({ content: t, category: patterns[i].category }); break; }
        }
        return facts;
    },

    _ceRuntimeProcessPocketMessage: function(roleId, text) {
        var facts = this._ceRuntimeExtractUserFacts(text);
        for (var i = 0; i < facts.length; i++) {
            this._ceRuntimeAddLongTermMemory(roleId, facts[i].content, facts[i].category, 'pocket_runtime');
        }
        return facts.length;
    },

    // P4/P5：AI 整理默认生效，用户可随时编辑或删除；受保护记忆不被 AI 覆盖。
    _ceMemoryIsProtected: function(memory) {
        return !!(memory && (memory.protected === true || memory.source === 'manual' || memory.source === 'legacy_migration'));
    },
    _ceMemoryImportanceScore: function(level) {
        var n = Math.max(1, Math.min(3, Number(level) || 1));
        return n === 3 ? 85 : (n === 2 ? 65 : 40);
    },
    // 默认采用：旧的待审核数据在更新后自动生效；用户仍可随时编辑或删除。
    _ceAutoApprovePendingMemories: function() {
        if (!app._featOn('pk_feat_memory_auto_approve', true)) return;
        (app.roles || []).forEach(function(role) {
            if (!role || role.isSystem || role.id === 1) return;
            var c = app._ceGetCharacter(role.id);
            if (!c || !Array.isArray(c.longTermMemory) || !c.longTermMemory.some(function(m) { return m && m.reviewStatus; })) return;
            app._ceWriteCharacter(role.id, function(ch) {
                var now = Date.now(), backups = [], kept = [];
                ch.longTermMemory.forEach(function(m) {
                    if (!m || !m.reviewStatus) { kept.push(m); return; }
                    if (m.reviewStatus === 'pending_delete' && !app._ceMemoryIsProtected(m)) {
                        backups.push(app._ceClone(m)); return;
                    }
                    if (m.reviewStatus === 'pending_update') {
                        backups.push(app._ceClone(m));
                        m.content = m.pendingContent || m.content;
                        m.categories = [m.pendingCategory || (m.categories && m.categories[0]) || 'character_experience'];
                        m.keywords = Array.isArray(m.pendingKeywords) ? m.pendingKeywords : (m.keywords || []);
                        if (m.pendingImportanceLevel) {
                            m.importanceLevel = m.pendingImportanceLevel;
                            m.importance = app._ceMemoryImportanceScore(m.importanceLevel);
                        }
                        m.relevance = Array.from(new Set((m.categories || []).concat(m.keywords || [])));
                    }
                    delete m.reviewStatus; delete m.pendingDelete; delete m.pendingContent; delete m.pendingCategory; delete m.pendingKeywords; delete m.pendingImportanceLevel;
                    m.updatedAt = now; kept.push(m);
                });
                ch.longTermMemory = kept;
                if (!ch.meta) ch.meta = {};
                if (backups.length) ch.meta.memoryBackup = { at: now, category: 'memory_auto_approve', items: backups };
            });
        });
    },
    _ceMemoryOrganizeSystem: function() {
        return '你在整理角色与用户的长期记忆。只从“新增聊天”中提取有长期价值且明确发生或被明确陈述的信息：稳定偏好、用户事实、约定、关系变化、重要共同经历、长期计划。不得猜测或补全；不得把角色扮演台词写成用户的现实事实，共同经历按所在故事世界记录。\n' +
            '对照“现有记忆”决定新增、更新或删除；相同内容合并更新，不要重复记录。删除仅限内容明确过时或已被新事实替代，不得因为暂时没提到而删除。protected=true 的条目不得修改或删除。\n' +
            '每条不超过60字，提供3—5个关键词和重要度1—3。没有值得记录的内容就不返回操作。\n' +
            '只输出JSON：{"operations":[{"action":"add|update|delete","id":"更新或删除时填写原ID","category":"character_experience|important_event|relationship_event|promise|goal_event|preference|user_related_fact","content":"记忆内容","keywords":["关键词"],"importance":1}]}';
    },
    _ceMemoryOrganizeMessages: function(role, character) {
        var cursor = Number(character && character.meta && character.meta.memoryOrganize && character.meta.memoryOrganize.lastProcessedTs) || 0;
        var all = (app.chats[role.id] || []).filter(function(m) {
            return m && (m.sender === 'user' || m.sender === 'ai') && (m.msgType === 'text' || !m.msgType) && Number(m.ts) > 0 && m.content && String(m.content.text || '').trim();
        }).map(function(m) {
            return { ts: Number(m.ts), sender: m.sender, text: String(m.content.text || '').trim().replace(/\s+/g, ' ').slice(0, 500) };
        }).sort(function(a, b) { return a.ts - b.ts; });
        if (!all.length) return null;
        var actualLatestTs = all[all.length - 1].ts;
        var selected = cursor ? all.filter(function(m) { return m.ts > cursor; }).slice(0, 40) : all.slice(-40);
        if (!selected.length) return null;
        var bounded = [], used = 0, boundedItems = [];
        for (var i = 0; i < selected.length; i++) {
            var item = selected[i];
            var line = (item.sender === 'user' ? '用户' : app._ceName(role)) + '（' + app._ceLocalDayKey(item.ts) + '）：' + item.text;
            if (bounded.length && used + line.length > 12000) break;
            bounded.push(line); boundedItems.push(item); used += line.length;
            if (used >= 12000) break;
        }
        if (!bounded.length) return null;
        return { lines: bounded.join('\n'), lastTs: boundedItems[boundedItems.length - 1].ts, actualLatestTs: actualLatestTs, chars: used };
    },
    _ceMemoryOrganizeJsonRequest: function(cfg, requestOptions, timeoutMs) {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var options = requestOptions || {};
        if (controller) options = Object.assign({}, options, { signal: controller.signal });
        var timer = null;
        return new Promise(function(resolve, reject) {
            timer = setTimeout(function() {
                try { if (controller) controller.abort(); } catch (e) {}
                reject(new Error('memory_organize_timeout'));
            }, timeoutMs || 120000);
            Promise.resolve().then(function() {
                return app.requestTextAPI(cfg, options);
            }).then(function(r) { return r.json(); }).then(resolve, reject);
        }).then(function(data) { clearTimeout(timer); return data; }, function(err) { clearTimeout(timer); throw err; });
    },
    // AI 整理默认生效；关闭 auto_approve 时才使用待审核模式。受保护记忆始终不改。
    _ceApplyMemoryOrganizeOperations: function(roleId, operations, boundaryTs) {
        var allowed = ['character_experience','important_event','relationship_event','promise','goal_event','preference','user_related_fact'];
        var autoApprove = app._featOn('pk_feat_memory_auto_approve', true);
        var changed = 0;
        app._ceWriteCharacter(roleId, function(ch) {
            if (!Array.isArray(ch.longTermMemory)) ch.longTermMemory = [];
            var list = ch.longTermMemory, backups = [], now = Date.now();
            (Array.isArray(operations) ? operations : []).slice(0, 20).forEach(function(raw) {
                if (!raw || ['add','update','delete'].indexOf(raw.action) === -1) return;
                var action = raw.action;
                if (action === 'add') {
                    var content = String(raw.content || '').trim();
                    var category = String(raw.category || '');
                    if (!content || content.length > 60 || allowed.indexOf(category) === -1) return;
                    var duplicate = list.some(function(m) { return m && (String(m.content || '').trim() === content || String(m.pendingContent || '').trim() === content); });
                    if (duplicate) return;
                    var keywords = Array.isArray(raw.keywords) ? raw.keywords.map(function(x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 5) : [];
                    var level = Math.max(1, Math.min(3, Number(raw.importance) || 1));
                    var newMemory = { id: 'ce_ai_mem_' + now + '_' + Math.random().toString(36).substr(2, 6), content: content, categories: [category], tags: [], keywords: keywords, time: boundaryTs || now, importance: app._ceMemoryImportanceScore(level), importanceLevel: level, relevance: Array.from(new Set([category].concat(keywords))), source: 'ai_organizer', protected: false, createdAt: now, updatedAt: now };
                    if (!autoApprove) newMemory.reviewStatus = 'pending_add';
                    list.push(newMemory);
                    changed++; return;
                }
                var target = list.find(function(m) { return m && m.id === raw.id; });
                if (!target || app._ceMemoryIsProtected(target)) return;
                if (action === 'delete') {
                    if (!autoApprove && target.reviewStatus === 'pending_add') return;
                    backups.push(app._ceClone(target));
                    if (autoApprove) {
                        var deleteIndex = list.indexOf(target);
                        if (deleteIndex !== -1) list.splice(deleteIndex, 1);
                    } else {
                        target.reviewStatus = 'pending_delete'; target.pendingDelete = true;
                        delete target.pendingContent; delete target.pendingCategory; delete target.pendingKeywords; delete target.pendingImportanceLevel;
                        target.updatedAt = now;
                    }
                    changed++; return;
                }
                var nextContent = String(raw.content || '').trim();
                var nextCategory = String(raw.category || (target.categories && target.categories[0]) || '');
                if (!nextContent || nextContent.length > 60 || allowed.indexOf(nextCategory) === -1) return;
                var nextKeywords = Array.isArray(raw.keywords) ? raw.keywords.map(function(x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 5) : [];
                var nextLevel = Math.max(1, Math.min(3, Number(raw.importance) || target.importanceLevel || 2));
                backups.push(app._ceClone(target));
                if (target.reviewStatus === 'pending_add' || autoApprove) {
                    target.content = nextContent; target.categories = [nextCategory]; target.keywords = nextKeywords;
                    target.importanceLevel = nextLevel; target.importance = app._ceMemoryImportanceScore(nextLevel);
                    target.relevance = Array.from(new Set([nextCategory].concat(nextKeywords)));
                    if (autoApprove) {
                        delete target.reviewStatus; delete target.pendingDelete; delete target.pendingContent; delete target.pendingCategory; delete target.pendingKeywords; delete target.pendingImportanceLevel;
                    }
                } else {
                    target.reviewStatus = 'pending_update'; target.pendingDelete = false;
                    target.pendingContent = nextContent; target.pendingCategory = nextCategory;
                    target.pendingKeywords = nextKeywords; target.pendingImportanceLevel = nextLevel;
                }
                target.updatedAt = now; changed++;
            });
            if (!ch.meta) ch.meta = {};
            if (backups.length) ch.meta.memoryBackup = { at: now, category: 'memory_organize', items: backups };
            ch.meta.memoryOrganize = Object.assign({}, ch.meta.memoryOrganize || {}, { lastProcessedTs: boundaryTs, lastRunAt: now });
        });
        return changed;
    },
    _ceOrganizeRoleMemory: function(role) {
        if (!role || !app._featOn('pk_feat_memory_organize', true)) return Promise.resolve(false);
        app._memoryOrganizeLocks = app._memoryOrganizeLocks || {};
        var lockKey = String(role.id);
        if (app._memoryOrganizeLocks[lockKey]) return Promise.resolve(false);
        var c = app._ceGetCharacter(role.id), cfg = app.config;
        if (!c || !cfg || !cfg.key || !cfg.url || !cfg.model) return Promise.resolve(false);
        var rateLimit = app._featOn('pk_feat_memory_organize_rate_limit', true);
        var attemptDay = app._ceLocalDayKey();
        if (rateLimit && c.meta && c.meta.memoryOrganize && c.meta.memoryOrganize.lastAttemptDay === attemptDay) return Promise.resolve(false);
        var batch = app._ceMemoryOrganizeMessages(role, c);
        if (!batch) return Promise.resolve(false);
        var existing = (Array.isArray(c.longTermMemory) ? c.longTermMemory : []).filter(function(m) { return m && m.id && String(m.content || '').trim(); }).slice(-60).map(function(m) {
            return { id: m.id, category: m.categories && m.categories[0] || 'character_experience', content: m.content, protected: app._ceMemoryIsProtected(m) };
        });
        var sys = app._ceMemoryOrganizeSystem();
        var userPrompt = '【现有记忆】\n' + JSON.stringify(existing) + '\n【新增聊天】\n' + batch.lines;
        app._ceWriteCharacter(role.id, function(ch) {
            if (!ch.meta) ch.meta = {};
            ch.meta.memoryOrganize = Object.assign({}, ch.meta.memoryOrganize || {}, { lastAttemptDay: attemptDay, lastAttemptAt: Date.now() });
        });
        app._memoryOrganizeLocks[lockKey] = true;
        return app._ceMemoryOrganizeJsonRequest(cfg, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: userPrompt }], temperature: 0.1 })
        }).then(function(d) {
            try { app._recordRequestLog({ ts: Date.now(), roleId: role.id, scene: 'memory_organize', callType: 'memory_organize', segmentChars: { system: sys.length, user: userPrompt.length }, refItems: [], cache: false, usage: d && d.usage ? d.usage : undefined }); } catch (logErr) {}
            var text = String(d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content || '').trim();
            var match = text.match(/\{[\s\S]*\}/);
            if (!match) throw new Error('memory_organize_invalid_json');
            var parsed = JSON.parse(match[0]);
            if (!parsed || !Array.isArray(parsed.operations)) throw new Error('memory_organize_invalid_operations');
            return app._ceApplyMemoryOrganizeOperations(role.id, parsed.operations, batch.lastTs);
        }).catch(function(err) { console.warn('记忆整理失败', err); throw err; }).then(function(result) {
            delete app._memoryOrganizeLocks[lockKey]; return result;
        }, function(err) { delete app._memoryOrganizeLocks[lockKey]; throw err; });
    },
    checkPendingMemoryOrganize: function() {
        if (!app._featOn('pk_feat_memory_organize', true) || app._memoryOrganizeScanning) return;
        if (!app.config || !app.config.key || !app.config.url || !app.config.model) return;
        var now = Date.now(), candidates = [];
        var rateLimit = app._featOn('pk_feat_memory_organize_rate_limit', true);
        var today = app._ceLocalDayKey(now);
        (app.roles || []).forEach(function(role) {
            if (!role || role.isSystem || role.id === 1) return;
            var c = app._ceGetCharacter(role.id); if (!c) return;
            if (rateLimit && c.meta && c.meta.memoryOrganize && c.meta.memoryOrganize.lastAttemptDay === today) return;
            var batch = app._ceMemoryOrganizeMessages(role, c);
            if (batch && now - batch.actualLatestTs >= 30 * 60 * 1000) candidates.push(role);
        });
        if (rateLimit && candidates.length > 1) candidates = candidates.slice(0, 1);
        if (!candidates.length) return;
        app._memoryOrganizeScanning = true;
        var chain = Promise.resolve();
        candidates.forEach(function(role) {
            chain = chain.then(function() { return app._ceOrganizeRoleMemory(role); }).catch(function() { return false; });
        });
        chain.then(function() { app._memoryOrganizeScanning = false; });
    },

    // 仅把“已经成为正式业务事件”的生活事件纳入 LTM；普通状态变化不写入。
    _ceRuntimeProcessLifeEvent: function(roleId, eventText) {
        var t = this._ceRuntimeNormalizeMemoryText(eventText);
        if (!t || !/(毕业|搬家|搬到|旅行|出国|工作|入职|辞职|获奖|生日|事故|失去|离开|回来|参加|完成|重大|家人|朋友|住在)/.test(t)) return null;
        return this._ceRuntimeAddLongTermMemory(roleId, t, 'character_experience', 'life_event_runtime');
    },

    // 只整理已经存在的 CE LTM：去重、合并相似项、补齐 importance/relevance；不生成新事实。
    _ceRuntimeConsolidateMemory: function(roleId) {
        var changed = false, result = false;
        this._ceWriteCharacter(roleId, function(c) {
            if (!Array.isArray(c.longTermMemory)) c.longTermMemory = [];
            var list = c.longTermMemory;
            for (var i = 0; i < list.length; i++) {
                var a = list[i];
                if (!a || a.reviewStatus || app._ceMemoryIsProtected(a)) continue;
                if (!Array.isArray(a.categories)) a.categories = ['other'];
                if (a.importance == null) a.importance = app._ceRuntimeImportance(a.categories[0], a.content || '');
                if (!Array.isArray(a.relevance) || a.relevance.length === 0) a.relevance = app._ceRuntimeRelevance(a.categories[0], a.content || '');
                if (!a.updatedAt) a.updatedAt = a.createdAt || Date.now();
                for (var j = i + 1; j < list.length; j++) {
                    var b = list[j];
                    if (!b || !Array.isArray(b.categories) || b.reviewStatus || app._ceMemoryIsProtected(b)) continue;
                    var sameCategory = a.categories.some(function(cat) { return b.categories.indexOf(cat) !== -1; });
                    if (!sameCategory) continue;
                    var sim = app._ceRuntimeSimilarity(a.content || '', b.content || '');
                    if (app._ceRuntimeNormalizeMemoryText(a.content) === app._ceRuntimeNormalizeMemoryText(b.content)) sim = 1;
                    if (sim >= 0.72) {
                        a.importance = Math.max(Number(a.importance) || 0, Number(b.importance) || 0);
                        a.relevance = Array.from(new Set((Array.isArray(a.relevance) ? a.relevance : []).concat(Array.isArray(b.relevance) ? b.relevance : [])));
                        a.updatedAt = Math.max(Number(a.updatedAt) || 0, Number(b.updatedAt) || 0, Date.now());
                        list.splice(j, 1); j--; changed = true;
                    }
                }
            }
            result = true;
        });
        app._ceAICompressMemory(roleId);
        return result && changed;
    },

    // 自动记的某一类超过 15 条时，让 AI 合并去重成不超过 10 条。
    // 手动添加/迁移来的记忆不动；合并前把被合并的原文备份在 meta.memoryBackup（只留最近一次）。
    _ceAICompressMemory: function(roleId) {
        var LIMIT = 15, KEEP = 10;
        var cfg = app.config;
        if (!cfg || !cfg.key || !cfg.url || app._memCompressing) return;
        var c = this._ceGetCharacter(roleId);
        if (!c || !Array.isArray(c.longTermMemory)) return;
        var protectedSources = ['manual', 'legacy_migration'];
        var cats = ['character_experience', 'important_event', 'promise', 'goal_event', 'relationship_event', 'preference', 'user_related_fact'];
        var cat = null, group = [];
        for (var i = 0; i < cats.length && !cat; i++) {
            var g = c.longTermMemory.filter(function(m) {
                return m && Array.isArray(m.categories) && m.categories[0] === cats[i] && protectedSources.indexOf(m.source) === -1 && !m.reviewStatus && m.protected !== true;
            });
            if (g.length > LIMIT) { cat = cats[i]; group = g; }
        }
        if (!cat) return;
        var ids = group.map(function(m) { return m.id; });
        var lines = group.map(function(m, k) { return (k + 1) + '、' + (m.content || ''); }).join('\n');
        var sys = '你在整理一个角色的长期记忆。把下面的记忆合并去重：相同或相近的合成一条，保留人名、时间、数字、约定等关键信息，丢掉琐碎和重复的内容，不要编造原文没有的事。合并后最多 ' + KEEP + ' 条，每条一句话。只返回 JSON 字符串数组，例如 [\"……\",\"……\"]，不要其他文字。';
        app._memCompressing = true;
        app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: lines }], temperature: 0.2 })
        }).then(function(r) { return r.json(); }).then(function(d) {
            try { app._recordRequestLog({ ts: Date.now(), roleId: roleId, scene: 'memory_compress', callType: 'memory_compress', segmentChars: { system: sys.length, user: lines.length }, refItems: [], cache: false, usage: d && d.usage ? d.usage : undefined }); } catch (logErr) {}
            var t = (d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
            var mm = t.match(/\[[\s\S]*\]/);
            if (!mm) return;
            var arr = JSON.parse(mm[0]).map(function(x) { return String(x || '').trim(); }).filter(Boolean).slice(0, KEEP);
            if (!arr.length) return;
            app._ceWriteCharacter(roleId, function(ch) {
                var now = Date.now();
                if (!ch.meta) ch.meta = {};
                ch.meta.memoryBackup = { at: now, category: cat, items: ch.longTermMemory.filter(function(m) { return m && ids.indexOf(m.id) !== -1; }) };
                ch.longTermMemory = ch.longTermMemory.filter(function(m) { return !(m && ids.indexOf(m.id) !== -1); });
                arr.forEach(function(text, k) {
                    ch.longTermMemory.push({
                        id: 'ce_rt_mem_' + now + '_' + k + '_' + Math.random().toString(36).substr(2, 5),
                        content: text, categories: [cat], tags: [], time: now, importance: 80,
                        relevance: app._ceRuntimeRelevance(cat, text), source: 'ai_consolidated', createdAt: now, updatedAt: now
                    });
                });
            });
            app.saveAll();
        }).catch(function(e) { console.warn('记忆合并失败', e); }).then(function() { app._memCompressing = false; });
    },

    // 只写 app.characterEngine → pk_characterEngine；绝不回写 app.roles。
    _ceSaveEngine: function() {
        var engine = this.characterEngine;
        if (!engine || engine.schemaVersion !== 1 || engine.migrationVersion !== 1 || !Array.isArray(engine.characters)) return false;
        // 清理已废弃的字段（注意：goals 是正式字段，不能删）
        if (Array.isArray(engine.characters)) {
            for (var _i = 0; _i < engine.characters.length; _i++) {
                var _ch = engine.characters[_i];
                if (_ch && _ch.personality) {
                    delete _ch.personality.core;
                    delete _ch.personality.behavior;
                    delete _ch.personality.speakingStyle;
                    delete _ch.personality.other;
                    delete _ch.personality.habits;
                    delete _ch.personality.values;
                }
                if (_ch && _ch.state) delete _ch.state.impression;
            }
        }
        localStorage.setItem(this.characterEngineStorageKey, JSON.stringify(engine));
        var rereadRaw = localStorage.getItem(this.characterEngineStorageKey);
        if (!rereadRaw) return false;
        var reread = JSON.parse(rereadRaw);
        if (reread.schemaVersion !== 1 || reread.migrationVersion !== 1 || !Array.isArray(reread.characters)) return false;
        this.characterEngine = reread;
        return true;
    },

    _ceWriteCharacter: function(roleId, writer) {
        var character = this._ceGetCharacter(roleId);
        if (!character || typeof writer !== 'function') return null;
        writer(character);
        character.meta = character.meta || {};
        character.meta.updatedAt = Date.now();
        return this._ceSaveEngine() ? character : null;
    },

    // 阶段：陌生(0-19) / 朋友(20-39) / 暧昧(40-54) / 恋人(55-79) / 伴侣(80-100)
    _ceAffectionStages: [
        { name: '陌生', min: 0, max: 19, base: 10 },
        { name: '朋友', min: 20, max: 39, base: 30 },
        { name: '暧昧', min: 40, max: 54, base: 47 },
        { name: '恋人', min: 55, max: 79, base: 67 },
        { name: '伴侣', min: 80, max: 100, base: 90 }
    ],
    _ceAffectionStageOf: function(score) {
        var s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
        var stages = this._ceAffectionStages;
        for (var i = 0; i < stages.length; i++) {
            if (s >= stages[i].min && s <= stages[i].max) return stages[i].name;
        }
        return stages[0].name;
    },
    _ceEnsureAffection: function(roleId) {
        var aff = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.affection || typeof c.affection !== 'object') {
                c.affection = { score: 25, trend: '稳定', initialized: true, history: [], updatedAt: null };
            }
            if (typeof c.affection.score !== 'number') c.affection.score = 25;
            if (!Array.isArray(c.affection.history)) c.affection.history = [];
            aff = c.affection;
        });
        return aff;
    },
    // 应用一次浓度变化（delta 已限幅），写历史，返回最新对象
    _ceApplyAffectionDelta: function(roleId, delta, reason) {
        var d = Math.round(Number(delta) || 0);
        // 普通一次最多 ±3，重大事件（确认关系/决裂等）才到 ±5；调用方已在提示词约束
        if (d < -5) d = -5;
        if (d > 5) d = 5;
        var result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.affection || typeof c.affection !== 'object') {
                c.affection = { score: 25, trend: '稳定', initialized: true, history: [], updatedAt: null };
            }
            var old = Math.max(0, Math.min(100, Math.round(c.affection.score || 0)));
            var next = Math.max(0, Math.min(100, old + d));
            var realDelta = next - old;
            c.affection.score = next;
            c.affection.trend = realDelta > 0 ? '升温' : (realDelta < 0 ? '降温' : '稳定');
            c.affection.updatedAt = Date.now();
            if (realDelta !== 0) {
                c.affection.history.push({
                    id: 'bond_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                    from: old, to: next, delta: realDelta,
                    reason: String(reason || '').slice(0, 80),
                    time: Date.now(), source: 'state_evaluation'
                });
                if (c.affection.history.length > 200) c.affection.history.splice(0, c.affection.history.length - 200);
            }
            result = c.affection;
        });
        return result;
    },
    // 手动设定浓度（她手动调整，优先级最高）
    _ceSetAffectionScore: function(roleId, score, reason) {
        var result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.affection || typeof c.affection !== 'object') {
                c.affection = { score: 25, trend: '稳定', initialized: true, history: [], updatedAt: null };
            }
            var old = Math.max(0, Math.min(100, Math.round(c.affection.score || 0)));
            var next = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
            c.affection.score = next;
            c.affection.trend = next > old ? '升温' : (next < old ? '降温' : '稳定');
            c.affection.updatedAt = Date.now();
            if (next !== old) {
                c.affection.history.push({
                    id: 'bond_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                    from: old, to: next, delta: next - old,
                    reason: String(reason || '手动设定'),
                    time: Date.now(), source: 'manual'
                });
                if (c.affection.history.length > 200) c.affection.history.splice(0, c.affection.history.length - 200);
            }
            result = c.affection;
        });
        return result;
    },

    // 属于生活线：Pocket + 瞬息共享同一份；剧本/IF 不读不写。
    _ceExStageList: ['前任·未放下', '前任·朋友', '前任·决裂'],
    _ceIsExStage: function(label) { return this._ceExStageList.indexOf(String(label || '')) !== -1; },
    // 显式记录的 stage（尤其前任）优先；否则按浓度映射
    _ceAffectionLabel: function(roleIdOrAff) {
        var aff = (roleIdOrAff && typeof roleIdOrAff === 'object' && 'score' in roleIdOrAff)
            ? roleIdOrAff
            : this._ceEnsureAffection(roleIdOrAff);
        if (aff && aff.stage && String(aff.stage).trim()) return String(aff.stage).trim();
        return this._ceAffectionStageOf(aff ? aff.score : 0);
    },
    _cePushBondHistory: function(aff, entry) {
        if (!Array.isArray(aff.history)) aff.history = [];
        entry.id = 'bond_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
        entry.time = Date.now();
        aff.history.push(entry);
        if (aff.history.length > 200) aff.history.splice(0, aff.history.length - 200);
    },
    // 手动选择正常阶段（陌生/朋友/暧昧/恋人/伴侣）：浓度落到该阶段基准；也是分手/复合的底层
    _ceSetAffectionStage: function(roleId, stage, reason) {
        var self = this, result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.affection || typeof c.affection !== 'object') {
                c.affection = { score: 25, trend: '稳定', initialized: true, history: [], updatedAt: null };
            }
            var oldLabel = self._ceAffectionLabel(c.affection);
            c.affection.stage = stage;
            for (var i = 0; i < self._ceAffectionStages.length; i++) {
                if (self._ceAffectionStages[i].name === stage) { c.affection.score = self._ceAffectionStages[i].base; break; }
            }
            c.affection.updatedAt = Date.now();
            if (oldLabel !== stage) {
                self._cePushBondHistory(c.affection, { from: c.affection.score, to: c.affection.score, delta: 0, reason: '关系阶段：' + (reason || stage), source: 'manual', stageChange: true, fromStage: oldLabel, toStage: stage });
            }
            result = c.affection;
        });
        this.saveAll();
        return result;
    },
    // 分手：进入前任子阶段（未放下/朋友/决裂），不会自动退回朋友或陌生人
    _ceBreakup: function(roleId, subType, reason) {
        if (!this._ceIsExStage(subType)) subType = '前任·未放下';
        return this._ceSetAffectionStage(roleId, subType, reason || '分手');
    },
    // 复合：前任回到恋人，浓度至少抬到恋人档低位
    _ceReunion: function(roleId, reason) {
        var self = this, result = null;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.affection || typeof c.affection !== 'object') {
                c.affection = { score: 60, trend: '升温', initialized: true, history: [], updatedAt: null };
            }
            var oldLabel = self._ceAffectionLabel(c.affection);
            var oldScore = Math.max(0, Math.min(100, Math.round(c.affection.score || 0)));
            c.affection.stage = '恋人';
            if (typeof c.affection.score !== 'number' || c.affection.score < 58) c.affection.score = 60;
            c.affection.trend = '升温';
            c.affection.updatedAt = Date.now();
            if (oldLabel !== '恋人') {
                self._cePushBondHistory(c.affection, { from: oldScore, to: c.affection.score, delta: c.affection.score - oldScore, reason: reason || '复合', source: 'manual', stageChange: true, fromStage: oldLabel, toStage: '恋人' });
            }
            result = c.affection;
        });
        this.saveAll();
        return result;
    },
    // 信任 / 肢体亲密意愿：手动优先，否则按阶段+浓度推导
    _ceAffinityValues: function(roleId) {
        var aff = this._ceEnsureAffection(roleId);
        if (!aff) return { trust: 0, intimacy: 0, trustManual: false, intimacyManual: false };
        var s = Math.max(0, Math.min(100, aff.score || 0));
        var label = this._ceAffectionLabel(aff);
        var trustT = (typeof aff.trust === 'number') ? aff.trust : null;
        var intT = (typeof aff.intimacy === 'number') ? aff.intimacy : null;
        var trustBonus = (label === '恋人' || label === '伴侣') ? 6 : (label === '前任·决裂' ? -25 : 0);
        var trust = trustT != null ? trustT : Math.max(0, Math.min(100, s + trustBonus));
        var intDef;
        if (label === '伴侣') intDef = s - 6;
        else if (label === '恋人') intDef = s - 12;
        else if (label === '暧昧') intDef = s - 8;
        else if (label.indexOf('前任') === 0) intDef = (label === '前任·决裂' ? 5 : 20);
        else intDef = Math.max(0, s - 22);
        var intimacy = intT != null ? intT : Math.max(0, Math.min(100, intDef));
        return { trust: Math.round(trust), intimacy: Math.round(intimacy), trustManual: trustT != null, intimacyManual: intT != null };
    },
    _ceSetAffinity: function(roleId, key, value) {
        if (key !== 'trust' && key !== 'intimacy') return;
        var v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.affection || typeof c.affection !== 'object') c.affection = { score: 25, trend: '稳定', initialized: true, history: [], updatedAt: null };
            c.affection[key] = v;
        });
        this.saveAll();
    },
    _ceResetAffinity: function(roleId, key) {
        if (key !== 'trust' && key !== 'intimacy') return;
        this._ceWriteCharacter(roleId, function(c) { if (c.affection) { try { delete c.affection[key]; } catch (e) { c.affection[key] = undefined; } } });
        this.saveAll();
    },
    // 身体/需求：精力、困倦由真实时间算；陪伴需求由闲置时间+心情算；压力由状态评估给（默认30）。手动优先。
    _ceVitalsTimeCurve: function() {
        var d = new Date(), h = d.getHours() + d.getMinutes() / 60, sleepy;
        if (h < 5) sleepy = 90;
        else if (h < 7) sleepy = 72;
        else if (h < 9) sleepy = 36;
        else if (h < 12) sleepy = 15;
        else if (h < 14) sleepy = 46;
        else if (h < 18) sleepy = 18;
        else if (h < 21) sleepy = 26;
        else if (h < 23) sleepy = 52;
        else sleepy = 78;
        var energy = Math.max(5, Math.min(100, Math.round(98 - sleepy * 0.92)));
        return { sleepy: sleepy, energy: energy };
    },
    _ceIdleMinutes: function(roleId) {
        var last = null;
        try {
            var arr = (typeof app !== 'undefined' && app.chats) ? (app.chats[roleId] || []) : [];
            for (var i = arr.length - 1; i >= 0; i--) { var _ai = arr[i]; if (_ai && _ai.ts && !app._isHistDebugBubble(_ai)) { last = _ai.ts; break; } }
        } catch (e) {}
        var role = (typeof app !== 'undefined' && app.roles) ? app.roles.find(function(r) { return r.id === roleId; }) : null;
        if (!last && role && role.lastChatTime) last = role.lastChatTime;
        if (!last) return null;
        return Math.max(0, (Date.now() - last) / 60000);
    },
    _ceCompanyDefault: function(roleId, mood) {
        var idle = this._ceIdleMinutes(roleId), v = 32;
        if (idle != null) {
            if (idle < 30) v = 30;
            else if (idle < 180) v = 46;
            else if (idle < 720) v = 60;
            else if (idle < 2880) v = 76;
            else v = 86;
        }
        if (mood && /(低落|难过|孤单|委屈|想念|失落|寂寞|低落|沮丧)/.test(mood)) v = Math.min(100, v + 12);
        return Math.round(v);
    },
    _ceGetVitals: function(roleId) {
        var c = this._ceGetCharacter(roleId);
        if (!c) return null;
        var curve = this._ceVitalsTimeCurve();
        var mood = (c.state && c.state.mood) || '';
        var companyDef = this._ceCompanyDefault(roleId, mood);
        var stored = c.vitals || {};
        function pick(field, def) {
            var o = stored[field];
            if (o && typeof o === 'object' && typeof o.value === 'number') return { value: o.value, manual: !!o.manual };
            if (typeof o === 'number') return { value: o, manual: false };
            return { value: def, manual: false };
        }
        return {
            energy: pick('energy', curve.energy),
            sleepy: pick('sleepy', curve.sleepy),
            stress: pick('stress', 30),
            company: pick('company', companyDef)
        };
    },
    _ceSetVital: function(roleId, key, value, manual) {
        if (['energy', 'sleepy', 'stress', 'company'].indexOf(key) === -1) return;
        var x = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
        var isMan = manual !== false;
        this._ceWriteCharacter(roleId, function(c) {
            if (!c.vitals || typeof c.vitals !== 'object') c.vitals = {};
            c.vitals[key] = { value: x, manual: isMan, updatedAt: Date.now() };
        });
        this.saveAll();
    },
    // 自动评估写入（不覆盖手动值）
    _ceAutoSetVital: function(roleId, key, value) {
        if (['energy', 'sleepy', 'stress', 'company'].indexOf(key) === -1) return;
        var x = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
        var c = this._ceGetCharacter(roleId);
        var o = c && c.vitals ? c.vitals[key] : null;
        if (o && typeof o === 'object' && o.manual) return;
        this._ceWriteCharacter(roleId, function(ch) {
            if (!ch.vitals || typeof ch.vitals !== 'object') ch.vitals = {};
            ch.vitals[key] = { value: x, manual: false, updatedAt: Date.now() };
        });
    },
    _ceResetVitalsAuto: function(roleId) {
        this._ceWriteCharacter(roleId, function(c) {
            if (c.vitals && typeof c.vitals === 'object') {
                ['energy', 'sleepy', 'stress', 'company'].forEach(function(k) {
                    if (c.vitals[k] && typeof c.vitals[k] === 'object' && c.vitals[k].manual) c.vitals[k] = { value: null, manual: false };
                });
            }
        });
        this.saveAll();
    },
    _ceSetStateText: function(roleId, field, value) {
        if (['mood', 'concern', 'innerThought'].indexOf(field) === -1) return;
        var val = String(value == null ? '' : value).trim().slice(0, 600);
        this._ceWriteCharacter(roleId, function(c) { if (!c.state) c.state = {}; c.state[field] = val; });
        this.saveAll();
    },
    // 注入对话的一小行（情绪/烦恼/内心独白已在 Level 4 注入，这里只补关系阶段与此刻最强需求）
    _ceVitalsContextLine: function(role) {
        var c = this._ceGetCharacter(role && role.id);
        if (!c) return '';
        var aff = this._ceEnsureAffection(role.id);
        var label = this._ceAffectionLabel(aff);
        var line = '关系：' + label + '·' + (aff.trend || '稳定') + '（浓度' + (aff.score || 0) + '）';
        var v = this._ceGetVitals(role.id), cue = null;
        if (v) {
            if (v.company.value >= 65) cue = '此刻很需要陪伴';
            else if (v.stress.value >= 70) cue = '此刻压力较大、有点紧绷';
            else if (v.sleepy.value >= 75) cue = '现在很困、精力很低';
        }
        if (cue) line += '；' + cue;
        return '【关系状态】' + line;
    },

    _ceLogStore: function(character) {
        character.meta = character.meta || {};        character.meta.legacy = character.meta.legacy || {};
        character.meta.legacy.roleFields = character.meta.legacy.roleFields || {};
        if (!Array.isArray(character.meta.legacy.roleFields.logs)) character.meta.legacy.roleFields.logs = [];
        return character.meta.legacy.roleFields.logs;
    },

    _ceGetLifeLogs: function(role) {
        var c = this._ceGetCharacter(role && role.id);
        if (!c || !c.meta || !c.meta.legacy || !c.meta.legacy.roleFields || !Array.isArray(c.meta.legacy.roleFields.logs)) return [];
        return c.meta.legacy.roleFields.logs;
    },

    saveAll() {
        app._scheduleSave();
    },
    _saveTimer: null,
    _savePending: false,
    _saveBound: false,
    _saveWarned: false,
    _writeAll: function() {
        localStorage.setItem('pk_user', JSON.stringify(app.user));
        localStorage.setItem('pk_roles', JSON.stringify(app.roles));
        localStorage.setItem('pk_call_records', JSON.stringify(app.callRecords || []));
        localStorage.setItem('pk_cfg', JSON.stringify(app.config));
        localStorage.setItem('pk_traces', JSON.stringify(app.tracesData));
        localStorage.setItem('pk_tracesChats', JSON.stringify(app.tracesChats));
        localStorage.setItem('pk_tracesMeta', JSON.stringify(app.tracesMeta));
        localStorage.setItem('pk_script', JSON.stringify(app.scriptData));
        localStorage.setItem('pk_pomo', JSON.stringify(app.pomoData));
        localStorage.setItem('pk_activeMeetings', JSON.stringify(app.activeMeetings));
        localStorage.setItem('pk_moments', JSON.stringify(app.moments));
        localStorage.setItem('pk_moment_notifications', JSON.stringify(app.momentNotifications || []));
        localStorage.setItem('pk_customStyles', JSON.stringify(app.customStyles));
        localStorage.setItem('pk_xpModeTemplates', JSON.stringify(app.xpModeTemplates));
        localStorage.setItem('pk_activeXpModeId', app.activeXpModeId);
        localStorage.setItem('pk_worldbooks', JSON.stringify(app.worldbooks));
        localStorage.setItem('pk_activeStyle', app.activeStyleId);
        localStorage.setItem('pk_activeWorldbookId', app.activeWorldbookId);
        // 聊天记录：写入 IndexedDB 大仓库（容量大，不会撑爆 localStorage 的 5MB）
        // 注意：必须等 _migrateChats 加载完真实数据后才写，否则空数据会覆盖大仓库
        if (app._chatsLoaded) {
            app.chatsStore.save(app.chats).then(function() {
                try { if (localStorage.getItem('pk_chats')) localStorage.removeItem('pk_chats'); } catch (e) {}
            }).catch(function() {
                try { localStorage.setItem('pk_chats', JSON.stringify(app.chats)); } catch (e2) {
                    if (!app._saveWarned) { app._saveWarned = true; try { app._flash('存储空间不足，本次消息可能没存上，请尽快备份'); } catch(e3) {} }
                }
            });
        }
    },
    _scheduleSave: function() {
        if (!app._saveBound) {
            app._saveBound = true;
            var flushFn = function() { app._saveFlush(); };
            window.addEventListener('beforeunload', flushFn);
            window.addEventListener('pagehide', flushFn);
            document.addEventListener('visibilitychange', function() { if (document.visibilityState === 'hidden') app._saveFlush(); });
        }
        if (app._savePending) return;
        app._savePending = true;
        clearTimeout(app._saveTimer);
        app._saveTimer = setTimeout(function() {
            app._savePending = false;
            try { app._writeAll(); }
            catch (e) {
                if (!app._saveWarned) {
                    app._saveWarned = true;
                    try { app._flash('存储空间不足，本次消息可能没存上，请尽快备份'); } catch(e2) {}
                }
            }
        }, 150);
    },
    _saveFlush: function() {
        if (!app._savePending) return;
        app._savePending = false;
        clearTimeout(app._saveTimer);
        try { app._writeAll(); } catch (e) {}
    },
    
_tags: [],
addTag: function() {
    var input = document.getElementById('tag-input');
    var val = input.value.trim();
    if (!val) return;
    if (app._tags.length >= 5) { app.showModal('提示', '最多5个标签', '确定'); return; }
    if (val.length > 5) { app.showModal('提示', '每个标签最多5个字', '确定'); return; }
    if (app._tags.indexOf(val) !== -1) { app.showModal('提示', '标签已存在', '确定'); return; }
    app._tags.push(val);
    app._renderTags();
    input.value = '';
    input.focus();
},
removeTag: function(index) {
    app._tags.splice(index, 1);
    app._renderTags();
},
_renderTags: function() {
    var container = document.getElementById('tag-container');
    if (!container) return;
    var capsules = container.querySelectorAll('.tag-capsule');
    capsules.forEach(function(el) { el.remove(); });
    var wrapper = document.getElementById('tag-input-wrapper');
    app._tags.forEach(function(tag, idx) {
        var capsule = document.createElement('span');
        capsule.className = 'tag-capsule';
        capsule.innerHTML = esc(tag) + '<span class="tag-remove" data-index="' + idx + '">×</span>';
        container.insertBefore(capsule, wrapper);
    });
    container.querySelectorAll('.tag-capsule .tag-remove').forEach(function(el) {
        el.onclick = function(e) {
            e.stopPropagation();
            var idx = parseInt(this.getAttribute('data-index'));
            app.removeTag(idx);
        };
    });
    if (app._tags.length >= 5) {
        wrapper.style.display = 'none';
    } else {
        wrapper.style.display = 'flex';
    }
},
_loadTags: function(tags) {
    app._tags = tags || [];
    app._renderTags();
},
_clearTags: function() {
    app._tags = [];
    app._renderTags();
},
_loadRoleData: function(roleId) {
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role) return;
    document.getElementById('new-role-name').value = app._ceName(role) || '';
    document.getElementById('new-role-relationship').value = app._ceRelationshipToCharacter(role) || '';
    document.getElementById('new-role-prompt').value = app._cePrompt(role) || '';
        var editPreview = document.getElementById('avatar-preview');
    var editPlaceholder = document.getElementById('avatar-placeholder');
    if (app._ceAvatar(role) && app._ceAvatar(role).startsWith('img_')) {
        editPreview.src = '';
        editPreview.style.display = 'none';
        editPlaceholder.style.display = 'flex';
        app.imageDB.get(app._ceAvatar(role)).then(function(data) {
            if (data) {
                editPreview.src = data;
                editPreview.style.display = 'block';
                editPlaceholder.style.display = 'none';
            }
        }).catch(function() {});
    } else if (app._ceAvatar(role)) {
        editPreview.src = app._ceAvatar(role);
        editPreview.style.display = 'block';
        editPlaceholder.style.display = 'none';
    } else {
        editPreview.style.display = 'none';
        editPlaceholder.style.display = 'flex';
    }

    app._loadTags(app._ceTags(role));
    app.tempAvatar = app._ceAvatar(role) || '';
},
_clearEditState: function() {
    app._editingRoleId = null;
    app._tags = [];
    app.tempAvatar = '';
    document.getElementById('new-role-name').value = '';
    document.getElementById('new-role-relationship').value = '';
    document.getElementById('new-role-prompt').value = '';
    document.getElementById('avatar-preview').style.display = 'none';
    document.getElementById('avatar-placeholder').style.display = 'flex';
    app._renderTags();
},
backFromCreateRole: function() {
    app._clearEditState();
    app.navigateTo('pocket');
},

isVoiceMode: false,

toggleInputMode: function(enableVoice) {
    var row=document.getElementById('dynamic-input-row'),input=document.getElementById('chat-detail-input');
    if(!row)return;
    if(enableVoice){row.classList.add('voice-active-mode');this.isVoiceMode=true;if(input)input.blur();}
    else{row.classList.remove('voice-active-mode');this.isVoiceMode=false;}
},

handleRightAction: function() {
    var input = document.getElementById('chat-detail-input');
    if (this.isVoiceMode) {
        this.toggleInputMode(false);
        return;
    }
    if (input && input.value.trim()) {
        this.sendMessage();
        return;
    }
    if (input) input.focus();
},

updateRightActionIcon: function() {
    var row = document.getElementById('dynamic-input-row');
    var input = document.getElementById('chat-detail-input');
    if (!row || !input) return;
    row.classList.toggle('has-text', !!input.value.trim());
},

isRecording: false,
recBubbleElement: null,
recGroupElement: null,
waveAnimatorToken: null,
currentAction: 'normal',
startX: 0, startY: 0,

getFormattedTimeForMsg: function() {
    var now = new Date();
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var m = months[now.getMonth()];
    var d = now.getDate();
    var hrs = now.getHours();
    var ampm = hrs >= 12 ? 'PM' : 'AM';
    hrs = hrs % 12 || 12;
    var mins = String(now.getMinutes()).padStart(2, '0');
    return { date: m + ' ' + d, time: String(hrs).padStart(2, '0') + ':' + mins + ' ' + ampm };
},

startRecording: function(e) {
    if (!this.isVoiceMode) return;
    e.preventDefault();
    this.isRecording = true;
    this.currentAction = 'normal';
    var touch = e.touches ? e.touches[0] : e;
    this.startX = touch.clientX;
    this.startY = touch.clientY;
    
    var talkBtn = document.getElementById('talk-btn');
    if (talkBtn) talkBtn.style.background = 'var(--record-active)';
    
    // 显示 HUD
    var hud = document.getElementById('gesture-hud');
    if (hud) hud.style.display = 'block';
    
    // 重置 HUD 节点位置
    var leftNode = document.getElementById('hud-node-left');
    var rightNode = document.getElementById('hud-node-right');
    if (leftNode) { leftNode.style.left = '50%'; leftNode.style.bottom = '10px'; leftNode.style.transform = 'translate(-50%,0) scale(0)'; leftNode.style.opacity = '0'; }
    if (rightNode) { rightNode.style.left = '50%'; rightNode.style.bottom = '10px'; rightNode.style.transform = 'translate(-50%,0) scale(0)'; rightNode.style.opacity = '0'; }
    
    // 在聊天流中插入录音中气泡
    var flow = document.getElementById('chat-detail-messages');
    if (!flow) return;
    
    // 创建临时消息块
    var block = document.createElement('div');
    block.className = 'msg-wrapper me';
    block.style.alignSelf = 'flex-end';
    block.style.alignItems = 'flex-end';
    block.style.marginBottom = '12px';
    block.id = 'recording-block-' + Date.now();
    
    var bubble = document.createElement('div');
    bubble.className = 'chat-bubble me';
    bubble.style.padding = '7px 12px';
    bubble.style.background = 'var(--bubble-me)';
    bubble.style.borderBottomRightRadius = '4px';
    bubble.style.display = 'flex';
    bubble.style.alignItems = 'center';
    bubble.style.justifyContent = 'center';
    bubble.style.minWidth = '80px';
    bubble.style.height = '34px';
    
    var waveContainer = document.createElement('div');
    waveContainer.className = 'live-wave-container';
    waveContainer.style.display = 'flex';
    waveContainer.style.alignItems = 'center';
    waveContainer.style.gap = '3.5px';
    waveContainer.style.height = '20px';
    
    for (var i = 0; i < 8; i++) {
        var bar = document.createElement('span');
        bar.className = 'live-wave-bar';
        bar.style.width = '3px';
        bar.style.height = '5px';
        bar.style.background = 'var(--text-main)';
        bar.style.borderRadius = '2px';
        bar.style.transition = 'height 0.08s ease';
        waveContainer.appendChild(bar);
    }
    bubble.appendChild(waveContainer);
    block.appendChild(bubble);
    flow.appendChild(block);
    this.recBubbleElement = bubble;
    this.recGroupElement = block;
    flow.scrollTop = flow.scrollHeight;
    
    // 启动音波跳动
    this.liveWaveRender();
},

liveWaveRender: function() {
    if (!this.isRecording) return;
    var bars = document.querySelectorAll('.live-wave-bar');
    bars.forEach(function(bar) {
        var h = Math.floor(Math.random() * 20) + 4;
        bar.style.height = h + 'px';
    });
    this.waveAnimatorToken = setTimeout(this.liveWaveRender.bind(this), 70);
},

moveRecording: function(e) {
    if (!this.isRecording) return;
    var touch = e.touches ? e.touches[0] : e;
    var deltaY = this.startY - touch.clientY;
    var deltaX = touch.clientX - this.startX;
    var progress = Math.min(1, Math.max(0, deltaY / 130));
    
    var leftNode = document.getElementById('hud-node-left');
    var rightNode = document.getElementById('hud-node-right');
    if (!leftNode || !rightNode) return;
    
    if (progress < 0.25) {
        var singleScale = progress / 0.25;
        leftNode.style.transform = 'translate(-50%,0) scale(' + (singleScale * 0.7) + ')';
        rightNode.style.transform = 'translate(-50%,0) scale(' + (singleScale * 0.7) + ')';
        leftNode.style.opacity = singleScale;
        rightNode.style.opacity = singleScale;
        leftNode.style.left = '50%';
        rightNode.style.left = '50%';
        leftNode.style.bottom = (10 + progress * 40) + 'px';
        rightNode.style.bottom = (10 + progress * 40) + 'px';
        this.currentAction = 'normal';
    } else {
        var splitProgress = (progress - 0.25) / 0.75;
        var leftX = 50 - (splitProgress * 28);
        var rightX = 50 + (splitProgress * 28);
        var finalBottom = 10 + (progress * 70);
        leftNode.style.left = leftX + '%';
        rightNode.style.left = rightX + '%';
        leftNode.style.bottom = finalBottom + 'px';
        rightNode.style.bottom = finalBottom + 'px';
        leftNode.style.transform = 'translate(-50%,0) scale(1)';
        rightNode.style.transform = 'translate(-50%,0) scale(1)';
        leftNode.style.opacity = '1';
        rightNode.style.opacity = '1';
        
        if (deltaY > 60 && deltaX < -30) {
            this.currentAction = 'text';
        } else if (deltaY > 60 && deltaX > 30) {
            this.currentAction = 'cancel';
        } else {
            this.currentAction = 'normal';
        }
    }
},

endRecording: function(e) {
    if (!this.isRecording) return;
    this.isRecording = false;
    clearTimeout(this.waveAnimatorToken);
    
    var talkBtn = document.getElementById('talk-btn');
    if (talkBtn) talkBtn.style.background = '';
    var hud = document.getElementById('gesture-hud');
    if (hud) hud.style.display = 'none';
    
    var bubble = this.recBubbleElement;
    var group = this.recGroupElement;
    if (!bubble || !group) { this.recBubbleElement = null; this.recGroupElement = null; return; }
    
    var flow = document.getElementById('chat-detail-messages');
    
    if (this.currentAction === 'cancel') {
        if (group.parentNode) group.parentNode.removeChild(group);
    } else if (this.currentAction === 'text') {
        // 转文字：变成普通文本气泡
        bubble.className = 'chat-bubble me';
        bubble.style.padding = '7px 12px';
        bubble.style.background = 'var(--bubble-me)';
        bubble.style.borderBottomRightRadius = '4px';
        bubble.style.display = 'block';
        bubble.style.height = 'auto';
        bubble.style.minWidth = 'auto';
        bubble.innerText = '我想说的是，新寄到的茶我已经收到，晚点就去烹茶。';
        // TODO: 接入真实语音识别 API
    } else {
// === 按预览效果重构：语音气泡 + 转文字按钮平行布局 ===
var randomId = 'txt-me-' + Date.now();

// 1. 判断发送者（通过 group 是否在 .msg-wrapper.me 内）
var isMe = group.closest('.msg-wrapper.me') !== null;

// 2. 外面的容器（flex 水平排列）
var voiceRow = document.createElement('div');
voiceRow.className = 'voice-row-container';
voiceRow.style.display = 'flex';
voiceRow.style.alignItems = 'center';
voiceRow.style.gap = '10px';
voiceRow.style.width = '85%';
voiceRow.style.padding = '0 !important';
voiceRow.style.background = 'transparent !important';
voiceRow.style.border = 'none !important';
voiceRow.style.boxShadow = 'none !important';

// 己方消息：语音在右，按钮在左（反向排列）
// 对方消息：语音在左，按钮在右（正向排列）
if (isMe) {
    voiceRow.style.flexDirection = 'row-reverse';
} else {
    voiceRow.style.flexDirection = 'row';
}

// 3. 语音气泡本体
var voiceContainer = document.createElement('div');
voiceContainer.className = 'voice-bubble';
voiceContainer.style.display = 'flex';
voiceContainer.style.alignItems = 'center';
voiceContainer.style.gap = '12px';
voiceContainer.style.padding = '7px 12px';
voiceContainer.style.borderRadius = '12px';
voiceContainer.style.minWidth = '110px';
voiceContainer.style.cursor = 'pointer';
voiceContainer.style.userSelect = 'none';
voiceContainer.style.transition = 'opacity 0.1s';
voiceContainer.style.height = '34px';
// 根据发送者设置背景
if (isMe) {
    voiceContainer.style.backgroundColor = 'var(--bubble-me)';
    voiceContainer.style.border = 'var(--bubble-border)';
} else {
    voiceContainer.style.backgroundColor = 'var(--bubble-char)';
    voiceContainer.style.border = 'var(--bubble-border)';
    voiceContainer.style.boxShadow = 'var(--bubble-shadow)';
}
voiceContainer.onclick = function() { app.togglePlayVoice(this); };

// 播放图标
var playIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
playIcon.setAttribute('viewBox', '0 0 24 24');
playIcon.style.width = '16px';
playIcon.style.height = '16px';
playIcon.style.fill = 'var(--text-main)';
playIcon.style.flexShrink = '0';
var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
path.setAttribute('class', 'play-path');
path.setAttribute('d', 'M8 5v14l11-7z');
playIcon.appendChild(path);
voiceContainer.appendChild(playIcon);

// 音波条
var waveDiv = document.createElement('div');
waveDiv.className = 'voice-wave';
waveDiv.style.display = 'flex';
waveDiv.style.alignItems = 'center';
waveDiv.style.gap = '3px';
waveDiv.style.height = '16px';
var heights = [6, 14, 8, 5];
for (var i = 0; i < 4; i++) {
    var bar = document.createElement('span');
    bar.className = 'voice-bar';
    bar.style.width = '3px';
    bar.style.background = 'var(--text-main)';
    bar.style.borderRadius = '2px';
    bar.style.height = heights[i] + 'px';
    waveDiv.appendChild(bar);
}
voiceContainer.appendChild(waveDiv);

// 时长
var dur = document.createElement('span');
dur.className = 'voice-duration';
dur.style.fontSize = '13px';
dur.style.fontWeight = '500';
dur.style.color = 'var(--text-sub)';
dur.style.marginLeft = 'auto';
dur.innerText = '4"';
voiceContainer.appendChild(dur);

// 4. 转文字按钮
var transBtn = document.createElement('button');
transBtn.className = 'btn-trans-text';
transBtn.style.width = '26px';
transBtn.style.height = '26px';
transBtn.style.background = 'none';
transBtn.style.border = 'none';
transBtn.style.display = 'flex';
transBtn.style.alignItems = 'center';
transBtn.style.justifyContent = 'center';
transBtn.style.cursor = 'pointer';
transBtn.style.color = 'var(--text-sub)';
transBtn.style.opacity = '0.5';
transBtn.style.flexShrink = '0';
transBtn.style.transition = 'all 0.2s ease';
transBtn.onclick = function(e) { e.stopPropagation(); app.toggleTransText(this, randomId); };
var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
svg.setAttribute('viewBox', '0 0 24 24');
svg.style.width = '18px';
svg.style.height = '18px';
svg.style.fill = 'none';
svg.style.stroke = 'currentColor';
svg.style.strokeWidth = '1.8';
svg.style.strokeLinecap = 'round';
svg.style.strokeLinejoin = 'round';
var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
c.setAttribute('cx', '12');
c.setAttribute('cy', '12');
c.setAttribute('r', '9');
svg.appendChild(c);
var l1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
l1.setAttribute('d', 'M8 9h8M8 12h8M8 15h5');
l1.setAttribute('fill', 'none');
l1.setAttribute('stroke', 'currentColor');
l1.setAttribute('stroke-width', '1.5');
l1.setAttribute('stroke-linecap', 'round');
svg.appendChild(l1);
var l2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
l2.setAttribute('x1', '12');
l2.setAttribute('y1', '9');
l2.setAttribute('x2', '12');
l2.setAttribute('y2', '15');
svg.appendChild(l2);
transBtn.appendChild(svg);

// 5. 组装：把语音气泡和转文字按钮放进同一行
voiceRow.appendChild(voiceContainer);
voiceRow.appendChild(transBtn);

// 6. 移除旧的 bubble 占位，插入 voiceRow
bubble.style.display = 'none';
group.insertBefore(voiceRow, bubble);
group.removeChild(bubble);

// 7. 创建展开文本（初始隐藏，在 voiceRow 下方独立存在）
var expDiv = document.createElement('div');
expDiv.className = 'voice-expanded-text';
expDiv.id = randomId;
expDiv.style.width = '85%';
expDiv.style.background = 'rgba(0, 0, 0, 0.008)';
expDiv.style.border = '1px dashed rgba(0, 0, 0, 0.03)';
expDiv.style.borderRadius = '10px';
expDiv.style.padding = '10px 12px';
expDiv.style.fontSize = '13.5px';
expDiv.style.lineHeight = '1.5';
expDiv.style.color = 'var(--text-sub)';
expDiv.style.display = 'none';
expDiv.style.animation = 'fadeInDown 0.2s ease-out forwards';
expDiv.style.textAlign = 'justify';
expDiv.style.marginTop = '2px';
if (isMe) {
    expDiv.style.alignSelf = 'flex-end';
} else {
    expDiv.style.alignSelf = 'flex-start';
}
expDiv.innerText = '“我想说的是，新寄到的茶我已经收到，晚点就去烹茶。”';

// 8. 将 expDiv 插入到 voiceRow 的后面（作为兄弟节点）
if (voiceRow.nextSibling) {
    group.insertBefore(expDiv, voiceRow.nextSibling);
} else {
    group.appendChild(expDiv);
}
    }
    
    // 保存语音消息到聊天记录
var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
if (role) {
    if (!app.chats[role.id]) app.chats[role.id] = [];
    app.chats[role.id].push({
        type: 'user',
        text: '',
        voice: { duration: '4"' },
        ts: Date.now()
    });
    app.saveAll();
}
    
    if (flow) flow.scrollTop = flow.scrollHeight;
    this.recBubbleElement = null;
    this.recGroupElement = null;
},

togglePlayVoice: function(el) {
    var path = el.querySelector('.play-path');
    if (!path) return;
    if (el.classList.contains('playing')) {
        el.classList.remove('playing');
        path.setAttribute('d', 'M8 5v14l11-7z');
    } else {
        document.querySelectorAll('.voice-bubble').forEach(function(b) {
            b.classList.remove('playing');
            var p = b.querySelector('.play-path');
            if (p) p.setAttribute('d', 'M8 5v14l11-7z');
        });
        el.classList.add('playing');
        path.setAttribute('d', 'M6 19h4V5H6v14zm8-14v14h4V5h-4z');
    }
},

toggleTransText: function(btn, textId) {
    var target = document.getElementById(textId);
    if (!target) return;
    if (target.style.display === 'block') {
        target.style.display = 'none';
        btn.classList.remove('active');
    } else {
        target.style.display = 'block';
        btn.classList.add('active');
    }
},

// === 语音专属“地下大仓库” (IndexedDB) ===
audioDB: {
    db: null, initPromise: null,
    init: function() {
        if (this.db) return Promise.resolve();
        if (this.initPromise) return this.initPromise;
        this.initPromise = new Promise(function(resolve, reject) {
            var request = indexedDB.open('IsleAndInkAudioDB', 1);
            request.onupgradeneeded = function(e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains('audios')) db.createObjectStore('audios', { keyPath: 'id' });
            };
            request.onsuccess = function(e) { app.audioDB.db = e.target.result; resolve(); };
            request.onerror = reject;
        });
        return this.initPromise;
    },
    save: function(id, base64Data) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.audioDB.db.transaction(['audios'], 'readwrite');
                tx.objectStore('audios').put({ id: id, data: base64Data });
                tx.oncomplete = resolve; tx.onerror = reject;
            });
        });
    },
    get: function(id) {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.audioDB.db.transaction(['audios'], 'readonly');
                var req = tx.objectStore('audios').get(id);
                req.onsuccess = function(e) { resolve(e.target.result ? e.target.result.data : null); };
                req.onerror = reject;
            });
        });
    },
    remove: function(id) {
        return this.init().then(function() {
            return new Promise(function(resolve) {
                var tx = app.audioDB.db.transaction(['audios'], 'readwrite');
                tx.objectStore('audios').delete(id);
                tx.oncomplete = resolve;
            });
        });
    },
    getAll: function() {
        return this.init().then(function() {
            return new Promise(function(resolve, reject) {
                var tx = app.audioDB.db.transaction(['audios'], 'readonly');
                var req = tx.objectStore('audios').getAll();
                req.onsuccess = function(e) { resolve(e.target.result || []); };
                req.onerror = function(e) { reject(e.target.error); };
            });
        });
    }
},

// 确保 app 存在且有 audioDB 的前提下执行
togglePlayVoiceMsg: function(msgId) {
    if (typeof app === 'undefined' || !app.audioDB) {
        console.error("系统还没准备好，再等几秒...");
        return;
    }
    var bubble = document.querySelector('.voice-bubble[onclick*="' + msgId + '"]');
    if (!bubble) bubble = document.querySelector('[onclick*="togglePlayVoiceMsg(\'' + escJs(msgId) + '\')"]');
    if (!bubble) return;
    var path = bubble.querySelector('.play-path');
    var audioEl = document.getElementById('audio-' + msgId);
    if (!audioEl) {
        var msg = app.chats[app.activeRoleId] ? app.chats[app.activeRoleId].find(function(m) { return m.ts === parseInt(msgId.split('-')[1]); }) : null;
        if (!msg || !msg.content) return;
        var audioId = msg.content.audioId || msg.content.audio;
        if (!audioId) return;
        app.audioDB.get(audioId).then(function(base64Data) {
            if (!base64Data) {
                app.showModal('提示', '音频数据丢失了', '确定');
                return;
            }
            app._renderVoiceWaveFromRaw(msgId, base64Data);
            var audioSrc;
            // 判断是否为纯十六进制字符串
            if (/^[0-9a-fA-F]+$/.test(base64Data)) {
                var hexStr = base64Data;
                var len = hexStr.length;
                var byteArray = new Uint8Array(len / 2);
                for (var j = 0; j < len; j += 2) {
                    byteArray[j / 2] = parseInt(hexStr.substring(j, j + 2), 16);
                }
                var blob = new Blob([byteArray], { type: 'audio/mpeg' });
                audioSrc = URL.createObjectURL(blob);
            } else {
                // 当作 Base64 处理
                audioSrc = base64Data.indexOf('data:') === 0 ? base64Data : 'data:audio/mpeg;base64,' + base64Data;
            }
            audioEl = new Audio(audioSrc);
            audioEl.id = 'audio-' + msgId;
            audioEl.onended = function() {
                if (audioEl._waveFrame) { cancelAnimationFrame(audioEl._waveFrame); audioEl._waveFrame = 0; }
                if (path) path.setAttribute('d', 'M8 5v14l11-7z');
                bubble.classList.remove('playing');
                // 播放结束保留按真实音频生成的静态波形，下一次播放时再由分析器实时驱动。
            };
            document.body.appendChild(audioEl);
            app._doPlayVoice(audioEl, bubble, path);
        }).catch(function(e) {
            app.showModal('提示', '读取音频失败', '确定');
        });
        return;
    }
    app._doPlayVoice(audioEl, bubble, path);
},

_renderVoiceWaveFromRaw: function(msgId, rawAudio) {
    var bubble = document.querySelector('.voice-bubble[onclick*="' + msgId + '"]');
    if (!bubble) return;
    var bars = bubble.querySelectorAll('.voice-bar');
    if (!bars.length) return;
    var bytes = app._audioRawToBytes(rawAudio);
    var ctx = app._getAudioCtx();
    if (!bytes || !ctx) return;
    var copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    ctx.decodeAudioData(copy, function(buffer) {
        if (!bubble.isConnected || !buffer || !buffer.getChannelData) return;
        var samples = buffer.getChannelData(0);
        var block = Math.max(1, Math.floor(samples.length / bars.length));
        bars.forEach(function(bar, index) {
            var peak = 0;
            var from = index * block, to = Math.min(samples.length, from + block);
            for (var j = from; j < to; j += 6) peak = Math.max(peak, Math.abs(samples[j] || 0));
            bar.style.height = Math.max(3, Math.round(3 + peak * 14)) + 'px';
            bar.style.opacity = String(.55 + Math.min(peak, 1) * .45);
        });
        var duration = bubble.querySelector('.voice-duration');
        if (duration) duration.textContent = Math.max(1, Math.round(buffer.duration)) + '″';
    }, function(err) { console.warn('[语音波形] 音频解码失败:', err); });
},

_doPlayVoice: function(audioEl, bubble, path) {
    if (bubble.classList.contains('playing')) {
        audioEl.pause();
        audioEl.currentTime = 0;
        bubble.classList.remove('playing');
        bubble.querySelectorAll('.voice-bar').forEach(function(b){b.style.height='';});
        if (path) path.setAttribute('d', 'M8 5v14l11-7z');
    } else {
        // 停止其他正在播放的
        document.querySelectorAll('.voice-bubble.playing').forEach(function(b) {
            b.classList.remove('playing');
            var p = b.querySelector('.play-path');
            if (p) p.setAttribute('d', 'M8 5v14l11-7z');
        });
        var playPromise = audioEl.play();
        if (playPromise && playPromise.catch) playPromise.catch(function(e) { bubble.classList.remove('playing'); if (path) path.setAttribute('d', 'M8 5v14l11-7z'); console.warn('[语音消息] 播放失败:', e); app._flash('当前语音无法播放，请重新点击'); });
        bubble.classList.add('playing');
        if (path) path.setAttribute('d', 'M6 19h4V5H6v14zm8-14v14h4V5h-4z');
        // 尽可能使用实际播放音频的频谱驱动声波；不支持时保留播放态动画
        try {
            if (!audioEl._waveAnalyser && (window.AudioContext || window.webkitAudioContext)) {
                var AC = window.AudioContext || window.webkitAudioContext;
                var ctx = new AC();
                var source = ctx.createMediaElementSource(audioEl);
                var analyser = ctx.createAnalyser();
                analyser.fftSize = 64;
                source.connect(analyser); analyser.connect(ctx.destination);
                audioEl._waveContext = ctx; audioEl._waveAnalyser = analyser;
                audioEl._waveSource = source;
            }
            if (audioEl._waveContext && audioEl._waveContext.state === 'suspended') audioEl._waveContext.resume();
            if (audioEl._waveAnalyser) {
                if (audioEl._waveFrame) cancelAnimationFrame(audioEl._waveFrame);
                var analyserNode = audioEl._waveAnalyser;
                var bars = bubble.querySelectorAll('.voice-bar');
                var data = new Uint8Array(analyserNode.frequencyBinCount);
                var drawWave = function() {
                    if (!bubble.classList.contains('playing') || audioEl.paused || audioEl.ended) { audioEl._waveFrame = 0; return; }
                    analyserNode.getByteFrequencyData(data);
                    bars.forEach(function(bar, idx) {
                        var val = data[Math.min(data.length - 1, idx * 2 + 1)] || 0;
                        bar.style.height = (4 + Math.round(val / 255 * 13)) + 'px';
                    });
                    audioEl._waveFrame = requestAnimationFrame(drawWave);
                };
                drawWave();
            }
        } catch(waveErr) { /* CSS 播放动画作为兼容回退 */ }
    }
},

toggleVoiceText: function(msgId) {
    var textDiv = document.getElementById('voice-text-' + msgId);
    if (textDiv) textDiv.style.display = (textDiv.style.display === 'block') ? 'none' : 'block';
},


base64ToBlob: function(base64, mimeType) {
    if (base64.indexOf('base64,') !== -1) {
        base64 = base64.split('base64,')[1];
    }
    var byteCharacters = atob(base64);
    var byteArrays = [];
    for (var offset = 0; offset < byteCharacters.length; offset += 512) {
        var slice = byteCharacters.slice(offset, offset + 512);
        var byteNumbers = new Array(slice.length);
        for (var i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
        }
        var byteArray = new Uint8Array(byteNumbers);
        byteArrays.push(byteArray);
    }
    return new Blob(byteArrays, { type: mimeType });
},

arrayBufferToBase64: function(buffer) {
    var binary = '';
    var bytes = new Uint8Array(buffer);
    var len = bytes.byteLength;
    for (var i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
},

    // 增加 80ms 延时外壳，让缩放动画有时间表演完
navigateTo(target) {
    // 收起所有键盘
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.contentEditable === 'true')) {
        document.activeElement.blur();
    }
    setTimeout(() => {
        this._navigateToCore(target);
    }, 80);
},
    
    // 原本的核心跳转逻辑，改名为 _navigateToCore 保护起来
    _navigateToCore(target) {
        app.previousView = app.currentView;

        document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
        var tb = $('theme-toggle-btn'); if (tb) tb.style.display = target === 'home' ? 'flex' : 'none';
        app.closeAllPopups();
        var tv = null;
        switch (target) {
            case 'home': tv = $('home-view'); app.currentView = 'home'; app.deliverPendingLetter(); if (app.homeApplyPositions) app.homeApplyPositions(true); break;
            case 'pocket': tv = $('pocket-view'); app.currentView = 'pocket'; app.renderPocketChatList(); app.updatePocketMeTab(); break;
            case 'traces': tv = $('traces-view'); app.currentView = 'traces'; app.tracesRenderCharRow(); break;
            case 'script': tv = $('script-view'); app.currentView = 'script'; app.scriptRenderCharRow(); break;
            case 'pomo': tv = $('pomo-view'); app.currentView = 'pomo'; app.pomoInit(); break;
            case 'mailbox': tv = $('mailbox-view'); app.currentView = 'mailbox'; app.renderMailbox(); break;
            case 'character-archive-view': tv = $('character-archive-view'); app.currentView = 'character-archive'; app.caInit(); break;
            case 'settings':
    tv = $('settings-view');
    app.currentView = 'settings';
    app.refreshSettingsStatus();
    // 滚动归位
    setTimeout(function() {
        var scrollDiv = document.querySelector('#settings-view .scroll-content');
        if (scrollDiv) scrollDiv.scrollTop = 0;
    }, 50);
    app.updateSettingsStatus();
    break;
             case 'api-chat-config-view':
    tv = $('api-chat-config-view');
    app.currentView = 'api-chat-config';
    app.loadTextAPIConfig();
    break;
             case 'api-vision-config-view':
    tv = $('api-vision-config-view');
    app.currentView = 'api-vision-config';
    app.loadVisionConfig();
    break;
             case 'api-draw-config-view':
    tv = $('api-draw-config-view');
    app.currentView = 'api-draw-config';
    break;
             case 'api-asr-config-view':
    tv = $('api-asr-config-view');
    app.currentView = 'api-asr-config';
    var ak = document.getElementById('asr-key');
    var ab = document.getElementById('asr-base-url');
    var am = document.getElementById('asr-model');
    if (ak) ak.value = localStorage.getItem('asr_key') || '';
    if (ab) { ab.value = 'https://api.openai.com/v1'; ab.readOnly = true; ab.style.opacity = '0.75'; }
    if (am) am.value = localStorage.getItem('asr_model') || 'whisper-1';
    break;
           case 'api-tts-config-view':
    tv = $('api-tts-config-view');
    app.currentView = 'api-tts-config';
    app.loadMinimaxConfig();
    break;
            case 'api-config': tv = $('api-config-view'); app.currentView = 'api-config'; app.loadAPIConfigInputs(); break;
            case 'style-config-view': tv = $('style-config-view'); app.currentView = 'style-config'; app.renderStylePage(); break;
            case 'xp-mode-config-view': tv = $('xp-mode-config-view'); app.currentView = 'xp-mode-config'; app.renderXpModePage(); break;
            case 'xp-mode-edit-view': tv = $('xp-mode-edit-view'); app.currentView = 'xp-mode-edit';
                if (!app.editingXpModeId) {
                    document.getElementById('xp-mode-edit-title').innerText = '新建模板';
                    document.getElementById('edit-xp-mode-name').value = '';
                    document.getElementById('edit-xp-mode-desc').value = '';
                    document.getElementById('xp-mode-delete-btn').style.display = 'none';
                }
                break;
            case 'persona-config-view': tv = $('persona-config-view'); app.currentView = 'persona-config'; app.renderPersonaList(); break;
            case 'persona-edit-view': tv = $('persona-edit-view'); app.currentView = 'persona-edit';
                if (!app.editingPersonaId) {
                    document.getElementById('persona-edit-title').innerText = '新建人设';
                    document.getElementById('edit-persona-name').value = '';
                    document.getElementById('edit-persona-desc').value = '';
                    document.getElementById('edit-persona-name').disabled = false;
                    document.getElementById('edit-persona-desc').disabled = false;
                    document.getElementById('persona-delete-btn').style.display = 'none';
                    var saveBtn = document.querySelector('#persona-edit-view button[onclick="app.savePersonaEdit()"]');
                    if (saveBtn) saveBtn.style.display = '';
                }
                break;
case 'worldbook-config-view': tv = $('worldbook-config-view'); app.currentView = 'worldbook-config'; if(app.renderWorldbookListWithToggle) app.renderWorldbookListWithToggle(); break;
case 'archive-library-view': tv = $('archive-library-view'); app.currentView = 'archive-library'; app.archiveShowPage(); break;
case 'memory-backup-view':
    tv = $('memory-backup-view');
    app.currentView = 'memory-backup';
    break;

case 'beautify-config-view':
    tv = $('beautify-config-view');
    app.currentView = 'beautify-config';
    break;
            case 'create-role-view':
    tv = $('create-role-view');
    app.currentView = 'create-role';
    if (app._editingRoleId) {
        setTimeout(function() { app._loadRoleData(app._editingRoleId); }, 50);
    } else {
        app._clearEditState();
    }
    break;
            case 'chat-detail-view': tv = $('chat-detail-view'); app.currentView = 'chat-detail'; break;
            case 'phone-call-view': tv = $('phone-call-view'); app.currentView = 'phone-call'; break;
            case 'role-letters': tv = $('role-letters'); app.currentView = 'role-letters'; break;
            case 'friend-settings-view':
    tv = $('friend-settings-view');
    app.currentView = 'friend-settings';
    break;
case 'role-home-view':
    tv = $('role-home-view');
    app.currentView = 'role-home';
    break;
case 'traces-view':
    tv = $('traces-view');
    app.currentView = 'traces';
    break;
            case 'sticker-manage-view': tv = $('sticker-manage-view'); app.currentView = 'sticker-manage'; app.renderStickerManage(); break;
            case 'art-style-config-view': tv = $('art-style-config-view'); app.currentView = 'art-style-config'; if (app.fillArtStyle) app.fillArtStyle(); break;
            case 'character-gallery-view': tv = $('character-gallery-view'); app.currentView = 'character-gallery'; if (app._galRender) app._galRender(); break;
            default: tv = $('home-view'); app.currentView = 'home';
        }
        if (tv) tv.classList.add('active');
        if (app._phoneShowFloating) app._phoneShowFloating();
    },

    showInviteSend: function() {
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (!role || role.id === 1) return;
        var panel = $('pocket-plus-panel'); if (panel) panel.style.display = 'none';
        var html = '<div style="display:flex;flex-direction:column;gap:12px;">' +
            '<div style="font-size:12px;color:var(--text-sub);">想对 ta 说的话（不超过 20 字）</div>' +
            '<input id="invite-text" maxlength="20" value="想见你" placeholder="填写想邀请他做的事" style="width:100%;background:var(--bg-card);border:none;border-radius:10px;padding:12px;font-size:15px;color:var(--text-main);outline:none;">' +
            '</div>';
        var mask = document.getElementById('p-modal-mask');
        document.getElementById('p-modal-title').innerText = '想见你';
        document.getElementById('p-modal-body').innerHTML = html;
        document.getElementById('p-btn-cancel').style.display = 'block';
        var btn = document.getElementById('p-btn-confirm');
        btn.innerText = '发送'; btn.style.display = 'block';
        btn.onclick = function() {
            var text = (document.getElementById('invite-text').value || '').trim() || '想见你';
            app.closeModal(mask);
            app.sendInvite(text);
        };
        app.openModal(mask);
    },

    enterTracesFromInvite: function(messageTs) {
        var roleId = app.activeRoleId;
        var role = app.roles.find(function(r) { return r.id === roleId; });
        if (!role || !roleId) return;
        var msgs = app.chats[roleId] || [];
        var recent = msgs.filter(function(m) { return m.msgType !== 'system_event' && m.msgType !== 'call_record' && !app._isHistDebugBubble(m); }).slice(-10);
        var lines = [];
        recent.forEach(function(m) {
            var who = (m.sender === 'user' || m.type === 'user') ? (app.user.homeName || '你') : app._ceName(role);
            var c = m.content || {};
            var body = c.text || c.inviteText || m.text || '';
            var structuredBody = app._formatStructuredChatEventForAI(m);
            if (structuredBody) body = structuredBody;
            else if (m.msgType === 'invite' || c.inviteText) body = '【想见你邀约】' + (c.inviteText || body) + '（状态：' + (c.inviteStatus || '待回应') + '）';
            else if (m.msgType === 'packet' || m.packet || c.packetAmount !== undefined) body = '【红包】' + (c.packetNote || c.note || '红包') + '，金额 ' + (c.packetAmount || c.amount || '') + '，状态 ' + (c.packetStatus || c.status || '已发送');
            if (body) lines.push(who + '：' + body);
        });
        app._pendingPocketContext = lines.join('\n');
        app.tracesActiveCharId = roleId;
        app.editorSource = 'traces';
        app.tracesContextSummary = app._pendingPocketContext;
        app.tracesContextMessages = [];
        // 在瞬息聊天流里插入一条“见面场景条”（持久化、可见、作为AI上下文），同一邀约不重复插
        var _rid = String(roleId);
        if (!app.tracesChats[_rid]) app.tracesChats[_rid] = [];
        var _inviteTs = messageTs || (app.chats[roleId] && app.chats[roleId].length ? app.chats[roleId][app.chats[roleId].length - 1].ts : Date.now());
        var _alreadyScene = app.tracesChats[_rid].some(function(m) { return m.kind === 'scene' && m.inviteTs === _inviteTs; });
        if (!_alreadyScene) {
            var _now = new Date();
            var _pad = function(n) { return n < 10 ? '0' + n : '' + n; };
            var _timeStr = (_now.getMonth() + 1) + '月' + _now.getDate() + '日 ' + _pad(_now.getHours()) + ':' + _pad(_now.getMinutes());
            var _sceneText = '你们在线上约好见面，现在线下见面了。' + (app._pendingPocketContext ? '见面之前，你们在线上聊到：\n' + app._pendingPocketContext : '');
            app.tracesChats[_rid].push({ ts: Date.now(), sender: 'sys', kind: 'scene', inviteTs: _inviteTs, time: _timeStr, text: _sceneText });
            app.saveAll();
        }
        app._pendingPocketContext = null;
        app.tracesStartEditor('chat');
    },

    sendInvite: function(text) {
        var roleId = app.activeRoleId;
        if (!roleId) return;
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        if (!role || role.id === 1) return;
        app.sendMessageCore(roleId, 'invite', { inviteText: text, inviteStatus: 'pending' }, 'user');
        var inviteMsg = app.chats[roleId][app.chats[roleId].length - 1];
        app._typing(true);
        var prompt = '（系统提示：用户刚刚向你发出了线下见面的邀请，卡片文案是「' + text + '」。请依据角色当前关系、性格和上下文，明确决定是否答应。第一行必须严格写 [同意] 或 [拒绝]，从第二行开始用角色语气自然回应。若不愿意或无法赴约，写 [拒绝]。不要输出其他标签。）';
        var settled = false;
        function finishError(message) {
            if (settled) return;
            settled = true;
            app._typing(false);
            if (inviteMsg && inviteMsg.content) { inviteMsg.content.inviteStatus = 'error'; inviteMsg.content.inviteError = String(message || '邀约回应失败'); }
            app.renderChatMessages(); app.saveAll();
            app._flash(message || '邀约回应失败，请检查网络或 API 配置后重试');
        }
        app.callAI({ scene: 'chat', role: role, userMessage: prompt, extra: { tempRules: '你正在回复用户的线下见面邀约。必须第一行输出 [同意] 或 [拒绝]，第二行起才是自然回应。不要只输出标签，不要遗漏这条消息。' }, cleanBrackets: false }).then(function(reply) {
            if (settled) return;
            reply = String(reply || '').trim();
            if (reply.indexOf('【AI请求失败】') === 0) {
                finishError('邀约回应失败：' + reply.replace(/^【AI请求失败】\s*/, ''));
                return;
            }
            if (!reply || reply.indexOf('请在设置中配置') !== -1 || reply.indexOf('请配置 API Key') !== -1 || reply.indexOf('网络波动中') !== -1) {
                finishError(reply && reply.indexOf('请') === 0 ? '请先检查 API 配置' : '邀约回应失败，请稍后重试');
                return;
            }
            var tag = reply.match(/\[(同意|拒绝)\]/);
            // 标签可能被模型放在第一句后；只接受明确标签，绝不从语气猜测同意。
            settled = true;
            app._typing(false);
            var accepted = !!tag && tag[1] === '同意';
            var hasDecision = !!tag;
            reply = reply.replace(/\[(同意|拒绝)\]/g, '').replace(/\[邀约\][^\n\r\[]*/g, '').trim();
            inviteMsg.content.inviteStatus = hasDecision ? (accepted ? 'accepted' : 'declined') : 'error';
            inviteMsg.content.inviteError = hasDecision ? '' : '角色未明确决定是否见面';
            inviteMsg.content.inviteResolvedAt = Date.now();
            var parts = reply ? app.splitIntoShortMessages(reply) : [];
            if (!parts.length && !hasDecision) parts = ['我看到了你的邀约，想再认真想一想，等我一下好吗？'];
            for (var i = 0; i < parts.length; i++) app.sendMessageCore(roleId, 'text', { text: parts[i] }, 'ai');
            app.renderChatMessages(); app.saveAll();
            if (!hasDecision) {
                app._flash('角色有回复，但没有明确表示同意或拒绝；暂不能进入瞬息');
            } else if (accepted) {
                // 角色同意了，还要用户确认才进瞬息
                app.showModal('他答应了', '他说想见你。现在就去见面吗？', '去见面', function() {
                    // 带上线上最近聊天作为前置剧情，进入瞬息（用邀约消息ts防止重复插场景条）
                    app.enterTracesFromInvite(inviteMsg.ts);
                });
                // 同时给一个"不去"的选项（showModal 只有一个按钮，用 flash 提示）
            } else {
                app._flash('他婉拒了这次见面');
            }
        }).catch(function(err) {
            console.warn('[邀约] AI 决策失败:', err);
            finishError('邀约回应失败，请检查网络后重试');
        });
    },

    closeAllPopups() {
        document.querySelectorAll('.preview-overlay').forEach(function(p) { p.style.display = 'none'; });
        var pp = $('pocket-plus-panel'); if (pp) pp.style.display = 'none';
        var sb = document.getElementById('pocket-sticker-bar'); if (sb) sb.style.display = 'none';
    },

// 显示呼吸圆（仿ChatGPT绝对相对位置，无多余头像）
showThinkingBubble: function() {
    if (document.getElementById('thinking-bubble')) return;
    
    var targetContainer = null;
    
    // 精确判断当前真正在显示的页面容器
    if (app.currentView === 'chat-detail') {
        targetContainer = document.getElementById('chat-detail-messages');
    } else if (app.currentView === 'traces-editor') {
        if (app.tracesEditorType === 'chat') {
            targetContainer = document.getElementById('chatScroller');
        } else {
            targetContainer = document.getElementById('articleScroller');
        }
    }
    
    if (!targetContainer) return;

    var bubbleDiv = document.createElement('div');
    bubbleDiv.id = 'thinking-bubble';
    
    // 所有模式统一：不需要头像，直接作为 AI 的新消息块追加在末尾
    if (app.currentView === 'chat-detail' || (app.currentView === 'traces-editor' && app.tracesEditorType === 'chat')) {
        bubbleDiv.className = 'msg-wrapper ai';
        bubbleDiv.style.alignSelf = 'flex-start';
        bubbleDiv.style.marginRight = 'auto'; // 强制靠左
        bubbleDiv.innerHTML = '<div class="thinking-bubble"><div class="thinking-dot"></div></div>';
    } else {
        // 瞬息文章流
        bubbleDiv.className = 'article-output-block';
        bubbleDiv.style.padding = '12px 16px';
        bubbleDiv.innerHTML = '<div class="thinking-bubble" style="padding:0;"><div class="thinking-dot"></div></div>';
    }
    
    targetContainer.appendChild(bubbleDiv);
    targetContainer.scrollTop = targetContainer.scrollHeight;
},

// 移除呼吸圆
removeThinkingBubble: function() {
    var bubble = document.getElementById('thinking-bubble');
    if (bubble) bubble.remove();
},


    toggleTheme() {
        var r = document.documentElement; var c = r.getAttribute('data-theme');
        if (c === 'dark') { r.setAttribute('data-theme', 'light'); localStorage.setItem('pk_theme', 'light'); }
        else { r.setAttribute('data-theme', 'dark'); localStorage.setItem('pk_theme', 'dark'); }
    },

    updateHomeUI() {
        $('home-clock').innerText = app.getClockStr();
        $('home-location').innerText = app.user.location;
        $('home-weather').innerText = app.user.weather;
        var inspoEl = $('home-widget-inspo');
        if (inspoEl) inspoEl.innerText = localStorage.getItem('pk_home_inspo') || '[请输入文本……]';
        var statusEl = $('home-widget-status');
        if (statusEl) statusEl.innerText = localStorage.getItem('pk_home_status') || '[请输入文本……]';
    },

    /* ========== 主桌面多页面 & 长按编辑排布 ========== */
    HOME_COLS: 4,
    HOME_ROWS: 5,
    HOME_CELL_H: 86,
    HOME_GAP_X: 16,
    HOME_GAP_Y: 12,
    _homeLayout: null,
    _homeEditing: false,
    _homeGestured: false,
    _homeDrag: null,
    _homeDragClickGuard: 0,
    _homeItemMeta: { inspo:{w:2,h:1}, status:{w:2,h:1}, pocket:{w:1,h:1}, traces:{w:1,h:1}, mailbox:{w:1,h:1}, script:{w:1,h:1}, pomo:{w:1,h:1}, archive:{w:1,h:1}, settings:{w:1,h:1}, music:{w:1,h:1}, musicfilm:{w:2,h:2} },
    _homeDefaultLayout: function() {
        return { seg: 0, pages: [[
            {id:'inspo',x:0,y:0,w:2,h:1}, {id:'pocket',x:2,y:0,w:1,h:1}, {id:'traces',x:3,y:0,w:1,h:1},
            {id:'mailbox',x:1,y:1,w:1,h:1}, {id:'script',x:2,y:1,w:1,h:1}, {id:'archive',x:3,y:1,w:1,h:1},
            {id:'status',x:0,y:2,w:2,h:1}, {id:'settings',x:2,y:2,w:1,h:1}, {id:'music',x:3,y:2,w:1,h:1},
            {id:'musicfilm',x:0,y:3,w:2,h:2}
        ]] };
    },
    homeLoadLayout: function() {
        var lay = null;
        try { var raw = localStorage.getItem('pk_home_layout'); if (raw) lay = JSON.parse(raw); } catch(e) { lay = null; }
        if (!lay || !Array.isArray(lay.pages) || !lay.pages.length) lay = this._homeDefaultLayout();
        var meta = this._homeItemMeta, seen = {};
        var self = this;
        lay.pages = lay.pages.map(function(pg) {
            return (Array.isArray(pg) ? pg : []).filter(function(it) {
                if (!it || !meta[it.id] || seen[it.id]) return false;
                seen[it.id] = true; it.w = meta[it.id].w; it.h = meta[it.id].h; return true;
            });
        });
        Object.keys(meta).forEach(function(id) {
            if (seen[id]) return;
            var mw = meta[id].w, mh = meta[id].h, spot = null, pi = 0;
            for (; pi < lay.pages.length; pi++) { spot = self._homeFindFree(lay.pages[pi], mw, mh); if (spot) break; }
            if (!spot) { lay.pages.push([]); pi = lay.pages.length - 1; spot = { x: 0, y: 0 }; }
            lay.pages[pi].push({ id: id, x: spot.x, y: spot.y, w: mw, h: mh });
        });
        if (!lay.pages.length) lay.pages = [[]];
        lay.seg = 0;
        this._homeLayout = lay;
        return lay;
    },
    _saveHomeLayout: function() {
        if (!this._homeLayout) return;
        var out = { pages: this._homeLayout.pages.map(function(pg) { return pg.map(function(it) { return {id:it.id,x:it.x,y:it.y,w:it.w,h:it.h}; }); }) };
        try { localStorage.setItem('pk_home_layout', JSON.stringify(out)); } catch(e) {}
    },
    _homeFlow: function(items) {
        var cols = this.HOME_COLS, occ = {}, res = {};
        for (var i = 0; i < items.length; i++) {
            var it = items[i], w = it.w || 1, h = it.h || 1, placed = false;
            for (var s = 0; !placed && s < cols * 40; s++) {
                var x = s % cols, y = Math.floor(s / cols);
                if (x + w > cols) continue;
                var ok = true;
                for (var yy = 0; yy < h && ok; yy++) for (var xx = 0; xx < w; xx++) if (occ[(y + yy) * cols + x + xx]) { ok = false; break; }
                if (!ok) continue;
                for (var y2 = 0; y2 < h; y2++) for (var x2 = 0; x2 < w; x2++) occ[(y + y2) * cols + x + x2] = 1;
                res[it.id] = { x: x, y: y, w: w, h: h }; placed = true;
            }
        }
        return res;
    },
    _homeFindFree: function(arr, w, h) {
        var cols = this.HOME_COLS, rows = this.HOME_ROWS, occ = {};
        arr.forEach(function(it) { for (var yy = 0; yy < (it.h || 1); yy++) for (var xx = 0; xx < (it.w || 1); xx++) occ[(it.y + yy) * cols + it.x + xx] = 1; });
        for (var y = 0; y + h <= rows; y++) for (var x = 0; x + w <= cols; x++) {
            var ok = true;
            for (var yy = 0; yy < h && ok; yy++) for (var xx = 0; xx < w; xx++) if (occ[(y + yy) * cols + x + xx]) { ok = false; break; }
            if (ok) return { x: x, y: y };
        }
        return null;
    },
    _homeReadOrder: function(pageItems) {
        return pageItems.slice().sort(function(a,b) { return a.y === b.y ? a.x - b.x : a.y - b.y; });
    },
    _homeNormalizePageArr: function(arr) {
        var ordered = arr.slice().sort(function(a,b) { return a.y === b.y ? a.x - b.x : a.y - b.y; });
        var pos = this._homeFlow(ordered);
        ordered.forEach(function(it) { it.x = pos[it.id].x; it.y = pos[it.id].y; });
    },
    _homeCellWPx: function() {
        var vp = $('home-pages-viewport');
        var pw = vp ? vp.clientWidth : 0;
        if (!pw) pw = (Math.min(window.innerWidth, 480) - 48);
        return (pw - this.HOME_GAP_X * (this.HOME_COLS - 1)) / this.HOME_COLS;
    },
    homeLayoutInit: function() {
        this.homeLoadLayout();
        this._homeBuildPages();
        this.homeApplyPositions(false);
        this.homeRenderDots();
        this._homeBindGestures();
        var self = this;
        requestAnimationFrame(function() { self.homeApplyPositions(false); });
        window.addEventListener('resize', function() { self.homeApplyPositions(false); });
    },
    _homeBuildPages: function() {
        var track = $('home-pages-track'); if (!track) return;
        var n = this._homeLayout.pages.length, addCard = $('home-add-page');
        var pages = Array.prototype.slice.call(track.querySelectorAll('.home-page'));
        while (pages.length < n) {
            var p = document.createElement('div');
            p.className = 'home-page'; p.id = 'home-page-' + pages.length;
            var del = document.createElement('button');
            del.className = 'home-page-del'; del.innerHTML = '&times;'; del.setAttribute('aria-label', '删除本页');
            (function(idx) { del.onclick = function(e) { e.stopPropagation(); app.homeRemovePage(idx); }; })(pages.length);
            p.appendChild(del);
            track.insertBefore(p, addCard);
            pages.push(p);
        }
        while (pages.length > n) { pages[pages.length - 1].remove(); pages.pop(); }
        pages.forEach(function(p, i) { p.classList.toggle('multi', i > 0); });
    },
    homeApplyPositions: function(smooth) {
        var track = $('home-pages-track'); if (!track) return;
        var pageEls = track.querySelectorAll('.home-page');
        var cellW = this._homeCellWPx(), cellH = this.HOME_CELL_H, gapX = this.HOME_GAP_X, gapY = this.HOME_GAP_Y;
        for (var pi = 0; pi < this._homeLayout.pages.length; pi++) {
            var pg = this._homeLayout.pages[pi], host = pageEls[pi]; if (!host) continue;
            for (var k = 0; k < pg.length; k++) {
                var it = pg[k], el = document.querySelector('[data-hid="' + it.id + '"]'); if (!el) continue;
                if (el.parentNode !== host) host.appendChild(el);
                var w = it.w || 1, wpx = w * cellW + (w - 1) * gapX;
                el.style.left = (it.x * (cellW + gapX)) + 'px';
                el.style.top = (it.y * (cellH + gapY)) + 'px';
                el.style.width = wpx + 'px';
                el.style.height = ((it.h || 1) * cellH + ((it.h || 1) - 1) * gapY) + 'px';
            }
        }
        this.homeSetTrack(!!smooth);
    },
    homeSetTrack: function(smooth) {
        var track = $('home-pages-track'); if (!track) return;
        track.classList.toggle('smooth', !!smooth);
        track.style.transform = 'translateX(' + (-(this._homeLayout.seg || 0) * 100) + '%)';
    },
    homeRenderDots: function() {
        var box = $('home-page-dots'); if (!box) return;
        var n = this._homeLayout.pages.length;
        box.classList.toggle('show', n > 1);
        box.innerHTML = '';
        var cur = Math.min(this._homeLayout.seg, n - 1);
        for (var i = 0; i < n; i++) {
            (function(i) { var d = document.createElement('span'); d.className = 'home-dot' + (i === cur ? ' active' : ''); d.onclick = function() { app._homeGoToSeg(i, true); }; box.appendChild(d); })(i);
        }
    },
    _homeGoToSeg: function(seg, smooth) {
        var n = this._homeLayout.pages.length;
        seg = Math.max(0, Math.min(seg, this._homeEditing ? n : n - 1));
        this._homeLayout.seg = seg;
        this.homeSetTrack(smooth);
        this.homeRenderDots();
    },
    homeEnterEdit: function() {
        if (this._homeEditing) return;
        this._homeEditing = true;
        $('home-view').classList.add('home-editing');
        this.homeRenderDots();
    },
    homeExitEdit: function() {
        this._homeEditing = false;
        $('home-view').classList.remove('home-editing');
        var n = this._homeLayout.pages.length;
        if (this._homeLayout.seg >= n) this._homeLayout.seg = n - 1;
        this.homeSetTrack(true); this.homeRenderDots();
        this._saveHomeLayout();
    },
    _homePageOf: function(id) {
        for (var i = 0; i < this._homeLayout.pages.length; i++) if (this._homeLayout.pages[i].some(function(it) { return it.id === id; })) return i;
        return 0;
    },
    _homeReorder: function(pi, dragId, tx, ty) {
        var cols = this.HOME_COLS, rows = this.HOME_ROWS, page = this._homeLayout.pages[pi];
        var drag = page.filter(function(it) { return it.id === dragId; })[0]; if (!drag) return;
        var dw = drag.w || 1, dh = drag.h || 1;
        tx = Math.max(0, Math.min(tx, cols - dw));
        ty = Math.max(0, Math.min(ty, rows - dh));
        function rectOf(x, y, w, h) { var c = []; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) c.push((y + yy) * cols + (x + xx)); return c; }
        var dragCells = rectOf(tx, ty, dw, dh), dragSet = {}; dragCells.forEach(function(s) { dragSet[s] = 1; });
        var collided = {};
        page.forEach(function(it) {
            if (it.id === dragId) return;
            if (rectOf(it.x, it.y, it.w || 1, it.h || 1).some(function(s) { return dragSet[s]; })) collided[it.id] = 1;
        });
        drag.x = tx; drag.y = ty;
        var occ = {};
        page.forEach(function(it) {
            if (it.id === dragId || collided[it.id]) return;
            rectOf(it.x, it.y, it.w || 1, it.h || 1).forEach(function(s) { occ[s] = it.id; });
        });
        dragCells.forEach(function(s) { occ[s] = dragId; });
        var self = this;
        Object.keys(collided).forEach(function(cid) {
            var cit = page.filter(function(q) { return q.id === cid; })[0];
            var cw = cit.w || 1, ch = cit.h || 1, placed = false;
            for (var s = 0; s < cols * rows && !placed; s++) {
                var cx = s % cols, cy = Math.floor(s / cols);
                if (cx + cw > cols || cy + ch > rows) continue;
                var need = rectOf(cx, cy, cw, ch), ok = true;
                for (var ni = 0; ni < need.length; ni++) if (occ[need[ni]]) { ok = false; break; }
                if (ok) { cit.x = cx; cit.y = cy; need.forEach(function(ss) { occ[ss] = cid; }); placed = true; }
            }
        });
    },
    _homeApplyPagePositions: function(pi) {
        var page = this._homeLayout.pages[pi], hosts = document.querySelectorAll('#home-pages-track .home-page'), host = hosts[pi];
        if (!host) return;
        var cellW = this._homeCellWPx(), cellH = this.HOME_CELL_H, gapX = this.HOME_GAP_X, gapY = this.HOME_GAP_Y;
        for (var k = 0; k < page.length; k++) {
            var it = page[k], el = document.querySelector('[data-hid="' + it.id + '"]'); if (!el) continue;
            var w = it.w || 1, wpx = w * cellW + (w - 1) * gapX;
            el.style.left = (it.x * (cellW + gapX)) + 'px';
            el.style.top = (it.y * (cellH + gapY)) + 'px';
            el.style.width = wpx + 'px';
            el.style.height = ((it.h || 1) * cellH + ((it.h || 1) - 1) * gapY) + 'px';
        }
    },
    _homeStartDrag: function(el, x, y, x0, y0) {
        this.homeEnterEdit();
        this._homeDragClickGuard = Date.now();
        var self = this, id = el.getAttribute('data-hid'), pi = this._homePageOf(id), rect = el.getBoundingClientRect();
        if (x0 == null) { x0 = x; y0 = y; }
        el.classList.add('home-dragging');
        var d = this._homeDrag = { id:id, el:el, pageIdx:pi, lastX:x, lastY:y,
            ox: x0 - (rect.left + rect.width / 2), oy: y0 - (rect.top + rect.height / 2),
            side: 0, edgeTimer: null, cell: '', created: {}, vacated: {}, snaps: {}, raf: 0 };
        this._homeSnapPage(d, pi);
        (function loop() { if (self._homeDrag !== d) return; self._homeDragFrame(); d.raf = requestAnimationFrame(loop); })();
    },
    _homeOnDragMove: function(x, y) {
        var d = this._homeDrag; if (!d) return;
        d.lastX = x; d.lastY = y;
    },
    _homeDragFrame: function() {
        var d = this._homeDrag; if (!d) return;
        var lay = this._homeLayout, page = lay.pages[d.pageIdx];
        var pageEl = document.querySelectorAll('#home-pages-track .home-page')[d.pageIdx], vp = $('home-pages-viewport');
        if (!page || !pageEl || !vp) return;
        var mine = page.filter(function(it) { return it.id === d.id; })[0]; if (!mine) return;
        var pr = pageEl.getBoundingClientRect(), vr = vp.getBoundingClientRect();
        var cellW = this._homeCellWPx(), cellH = this.HOME_CELL_H, gapX = this.HOME_GAP_X, gapY = this.HOME_GAP_Y;
        var w = d.el.offsetWidth, h = d.el.offsetHeight;
        var cx = d.lastX - d.ox * 1.08, cy = d.lastY - d.oy * 1.08;
        this._homeDragEdge(d, d.lastX, vr);
        var dw = mine.w || 1, dh = mine.h || 1;
        var tx = Math.max(0, Math.min(this.HOME_COLS - dw, Math.round((cx - w / 2 - pr.left) / (cellW + gapX))));
        var ty = Math.max(0, Math.min(this.HOME_ROWS - dh, Math.round((cy - h / 2 - pr.top) / (cellH + gapY))));
        var key = d.pageIdx + ':' + tx + ',' + ty;
        if (key !== d.cell) {
            d.cell = key;
            this._homeRestoreSnap(d);
            this._homeReorder(d.pageIdx, d.id, tx, ty);
            this._homeApplyPagePositions(d.pageIdx);
        }
        var baseX = pr.left + mine.x * (cellW + gapX) + w / 2, baseY = pr.top + mine.y * (cellH + gapY) + h / 2;
        d.el.style.transform = 'translate3d(' + (cx - baseX) + 'px,' + (cy - baseY) + 'px,0) scale(1.08)';
    },
    _homeSnapPage: function(d, pi) {
        if (d.snaps[pi]) return;
        var snap = {};
        this._homeLayout.pages[pi].forEach(function(it) { if (it.id !== d.id) snap[it.id] = { x: it.x, y: it.y }; });
        d.snaps[pi] = snap;
    },
    _homeRestoreSnap: function(d) {
        var snap = d.snaps[d.pageIdx]; if (!snap) return;
        this._homeLayout.pages[d.pageIdx].forEach(function(it) { if (it.id !== d.id && snap[it.id]) { it.x = snap[it.id].x; it.y = snap[it.id].y; } });
    },
    _homeDragEdge: function(d, x, vr) {
        var side = x < vr.left + 26 ? -1 : (x > vr.right - 26 ? 1 : 0), self = this;
        if (side === d.side) return;
        d.side = side; clearTimeout(d.edgeTimer); d.edgeTimer = null;
        if (!side) return;
        var fire = function() {
            if (self._homeDrag !== d || d.side !== side) return;
            self._homeDragSwitchPage(d, side);
            d.edgeTimer = setTimeout(fire, 800);
        };
        d.edgeTimer = setTimeout(fire, 450);
    },
    _homeDragSwitchPage: function(d, dir) {
        var lay = this._homeLayout, from = d.pageIdx, to = from + dir;
        if (to < 0) return false;
        var item = lay.pages[from].filter(function(it) { return it.id === d.id; })[0]; if (!item) return false;
        if (to >= lay.pages.length) {
            if (lay.pages[from].length < 2) return false;
            lay.pages.push([]); this._homeBuildPages(); d.created[lay.pages.length - 1] = 1;
        }
        var spot = this._homeFindFree(lay.pages[to], item.w || 1, item.h || 1);
        if (!spot) return false;
        this._homeRestoreSnap(d); this._homeApplyPagePositions(from);
        this._homeSnapPage(d, to);
        lay.pages[from] = lay.pages[from].filter(function(it) { return it !== item; });
        d.vacated[from] = 1;
        item.x = spot.x; item.y = spot.y; lay.pages[to].push(item);
        var host = document.querySelectorAll('#home-pages-track .home-page')[to];
        if (host) host.appendChild(d.el);
        d.pageIdx = to; d.cell = '';
        this._homeGoToSeg(to, true);
        this._homeApplyPagePositions(to);
        return true;
    },
    _homeOnDragEnd: function() {
        var d = this._homeDrag; if (!d) return;
        clearTimeout(d.edgeTimer); if (d.raf) cancelAnimationFrame(d.raf);
        this._homeDrag = null;
        d.el.classList.remove('home-dragging');
        d.el.style.transform = '';
        var lay = this._homeLayout, removed = false;
        for (var i = lay.pages.length - 1; i > 0; i--) if ((d.created[i] || d.vacated[i]) && lay.pages[i].length === 0) { lay.pages.splice(i, 1); removed = true; }
        if (removed) {
            lay.seg = Math.min(lay.seg, lay.pages.length - 1);
            this._homeBuildPages(); this.homeApplyPositions(true); this.homeRenderDots();
        }
        this._saveHomeLayout();
    },
    homeAddPage: function() {
        if (!this._homeEditing) this.homeEnterEdit();
        this._homeLayout.pages.push([]);
        this._homeBuildPages();
        this._homeGoToSeg(this._homeLayout.pages.length - 1, true);
        this.homeRenderDots();
        this._saveHomeLayout();
    },
    _homePageFits: function(pi, it) {
        var pos = this._homeFlow(this._homeReadOrder(this._homeLayout.pages[pi]).concat([it]));
        return pos[it.id].y + (it.h || 1) <= this.HOME_ROWS;
    },
    homeRemovePage: function(idx) {
        var lay = this._homeLayout; if (idx <= 0 || idx >= lay.pages.length) return;
        var moved = lay.pages[idx].slice();
        lay.pages.splice(idx, 1);
        var self = this, shift = 0;
        moved.forEach(function(it) {
            var t = idx - 1;
            while (t >= 0 && !self._homePageFits(t, it)) t--;
            if (t < 0) { lay.pages.unshift([]); t = 0; shift++; }
            lay.pages[t].push(it); self._homeNormalizePageArr(lay.pages[t]);
        });
        var start = Math.max(0, idx - 1 + shift);
        for (var p = start; p < lay.pages.length; p++) this._homeNormalizePageArr(lay.pages[p]);
        lay.seg = Math.min(lay.seg, lay.pages.length - 1);
        this._homeBuildPages();
        this.homeApplyPositions(true);
        this.homeRenderDots();
        this._saveHomeLayout();
    },
    _homeBindGestures: function() {
        if (this._homeGestured) return; this._homeGestured = true;
        var vp = $('home-pages-viewport'); if (!vp) return;
        var self = this, pressTimer = null, pressXY = null, swipe = null, pressItem = null;
        function itemOf(e) { return e.target && e.target.closest ? e.target.closest('[data-hid]') : null; }
        function down(x, y, e) {
            pressXY = { x:x, y:y };
            var it = itemOf(e);
            clearTimeout(pressTimer);
            pressItem = it;
            pressTimer = setTimeout(function() { if (it) self._homeStartDrag(it, x, y, pressXY ? pressXY.x : x, pressXY ? pressXY.y : y); else self.homeEnterEdit(); pressTimer = null; }, 500);
            swipe = { startX:x, startY:y, tracking:false };
        }
        function move(x, y, e) {
            if (pressTimer && pressXY) { var ddx = x - pressXY.x, ddy = y - pressXY.y; if (Math.abs(ddx) > 10 || Math.abs(ddy) > 10) { clearTimeout(pressTimer); pressTimer = null; } }
            if (!self._homeDrag && self._homeEditing && pressItem && pressXY && (Math.abs(x - pressXY.x) > 6 || Math.abs(y - pressXY.y) > 6)) {
                clearTimeout(pressTimer); pressTimer = null;
                self._homeStartDrag(pressItem, x, y, pressXY.x, pressXY.y);
            }
            if (self._homeDrag) { self._homeOnDragMove(x, y); if (e && e.preventDefault) e.preventDefault(); return; }
            if (swipe) {
                var dx = x - swipe.startX, dy = y - swipe.startY;
                if (!swipe.tracking && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) swipe.tracking = Math.abs(dx) > Math.abs(dy);
                if (swipe.tracking) {
                    var w = vp.clientWidth || 1, base = -self._homeLayout.seg * w;
                    var track = $('home-pages-track'); track.classList.remove('smooth');
                    track.style.transform = 'translateX(' + (base + dx) + 'px)';
                    if (e && e.preventDefault) e.preventDefault();
                }
            }
        }
        function up(x, y) {
            clearTimeout(pressTimer); pressTimer = null; pressItem = null;
            if (self._homeDrag) { self._homeOnDragEnd(); swipe = null; return; }
            if (swipe && swipe.tracking) {
                var w = vp.clientWidth || 1, dx = x - swipe.startX, cur = self._homeLayout.seg, target = cur;
                if (dx < -w * 0.25) target = cur + 1; else if (dx > w * 0.25) target = cur - 1;
                self._homeGoToSeg(target, true);
            }
            swipe = null;
        }
        vp.addEventListener('touchstart', function(e) { var t = e.touches[0]; down(t.clientX, t.clientY, e); }, { passive:true });
        vp.addEventListener('touchmove', function(e) { var t = e.touches[0]; move(t.clientX, t.clientY, e); }, { passive:false });
        vp.addEventListener('touchend', function(e) { var t = e.changedTouches[0]; up(t.clientX, t.clientY); });
        vp.addEventListener('touchcancel', function() { clearTimeout(pressTimer); pressItem = null; if (self._homeDrag) self._homeOnDragEnd(); swipe = null; });
        vp.addEventListener('mousedown', function(e) { if (e.button !== 0) return; down(e.clientX, e.clientY, e); e.preventDefault(); });
        window.addEventListener('mousemove', function(e) { if (swipe || self._homeDrag || pressTimer) move(e.clientX, e.clientY, e); });
        window.addEventListener('mouseup', function(e) { if (swipe || self._homeDrag) up(e.clientX, e.clientY); });
        vp.addEventListener('click', function(e) {
            var it = itemOf(e);
            var recentGuard = Date.now() - self._homeDragClickGuard < 400;
            if (it && (self._homeEditing || recentGuard)) { e.stopPropagation(); e.preventDefault(); }
        }, true);
        vp.addEventListener('contextmenu', function(e) { e.preventDefault(); });
        vp.addEventListener('selectstart', function(e) { e.preventDefault(); });
    },

    editHomeInfo(type) {
    app.quickEditTarget = type;
    var titles = { location: '修改地点', weather: '修改天气', name: '修改昵称', pid: '修改口袋码', bio: '修改个性签名' };
    var values = { location: app.user.location, weather: app.user.weather, name: app.user.homeName, pid: app.user.pid, bio: app.user.bio || '这人很懒，什么都没写' };
    $('quick-edit-title').innerText = titles[type] || '编辑';
    $('quick-edit-input').value = values[type] || '';
    // 控制"检测"按钮的显示：location 和 weather 显示，name 和 bio 隐藏
    var detectBtn = document.querySelector('#pop-quick-edit .quick-detect-btn');
    if (detectBtn) {
        detectBtn.style.display = (type === 'location' || type === 'weather') ? 'block' : 'none';
    }
    $('pop-quick-edit').style.display = 'flex';
},

    closeQuickEdit() { $('pop-quick-edit').style.display = 'none'; },

    saveQuickEdit() {
    var val = $('quick-edit-input').value.trim();
    if (app.quickEditTarget === 'caFriendRemark') {
        var roleId = app.quickEditCaRoleId;
        if (!roleId) { app.closeQuickEdit(); return; }
        var c = app._ceGetCharacter(roleId);
        var realName = (c && c.profile && c.profile.realName) || '';
        var remark = val || realName || '';
        if (remark) app._ceWriteCharacter(roleId, function(ch) { ch.profile.name = remark; });
        app._ceSetTalkyEnabled(roleId, true);
        app.caUpdateFriendBtn();
        app.quickEditCaRoleId = null;
        app.closeQuickEdit();
        app.renderPocketChatList();
        app.showModal('已加入', '已加入好友，可在聊天列表中找到', '确定');
        return;
    }
    if (!val) { app.closeQuickEdit(); return; }
    if (app.quickEditTarget === 'location') app.user.location = val;
    else if (app.quickEditTarget === 'weather') app.user.weather = val;
    else if (app.quickEditTarget === 'name') app.user.homeName = val;
    else if (app.quickEditTarget === 'pid') app.user.pid = val;
    else if (app.quickEditTarget === 'bio') {
        app.user.bio = val;
        // 更新界面上的签名显示
        var bioEl = document.getElementById('pocket-me-bio');
        if (bioEl) bioEl.innerText = val;
    }
    else if (app.quickEditTarget === 'friendName') {
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (role) {
            app._ceWriteCharacter(role.id, function(c) { c.profile.name = val; });
            document.getElementById('friend-name-display').innerText = val;
            document.getElementById('chat-detail-title').innerText = val;
        }
    }
    else if (app.quickEditTarget === 'roleName') {
        var role2 = app.roles.find(function(r) { return r.id === app.quickEditRoleId; });
        if (role2) {
            app._ceWriteCharacter(role2.id, function(c) { c.profile.name = val; });
            if (app.currentView === 'chat-detail') {
                document.getElementById('chat-detail-title').innerText = val;
            }
        }
    }
    app.saveAll(); app.updateHomeUI(); app.updatePocketMeTab(); app.renderPocketChatList(); app.closeQuickEdit();
},

    // 检测当前所在地点 / 天气（直接用手机定位，和输入框内容互不影响）
    fetchCurrentInfo() {
        var target = app.quickEditTarget;
        if (target !== 'location' && target !== 'weather') return;
        var input = $('quick-edit-input');
        if (!navigator.geolocation) { app.showModal('提示', '当前浏览器不支持定位', '确定'); return; }
        navigator.geolocation.getCurrentPosition(function(pos) {
            var lat = pos.coords.latitude;
            var lon = pos.coords.longitude;
            if (target === 'location') {
                fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=zh')
                    .then(function(r) { return r.json(); })
                    .then(function(data) {
                        var name = data.city || data.locality || data.principalSubdivision || '';
                        name = String(name).replace(/省$/, '').replace(/市$/, '').replace(/自治区$/, '').trim();
                        if (name) {
                            input.value = name;
                        } else {
                            app.showModal('提示', '未能获取到地点', '确定');
                        }
                    })
                    .catch(function() { app.showModal('提示', '获取地点失败，请检查网络', '确定'); });
            } else {
                fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code')
                    .then(function(r) { return r.json(); })
                    .then(function(wdata) {
                        var cur = wdata.current;
                        if (cur) {
                            input.value = app.weatherCodeZh(cur.weather_code) + ' ' + Math.round(cur.temperature_2m) + '℃';
                        } else {
                            app.showModal('提示', '未能获取到天气', '确定');
                        }
                    })
                    .catch(function() { app.showModal('提示', '获取天气失败，请检查网络', '确定'); });
            }
        }, function() {
            app.showModal('提示', '定位失败，请给浏览器定位权限，或改用手机系统浏览器打开', '确定');
        }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    },


    // 英文天气描述 → 中文
    weatherZh(en) {
        var map = {
            'Sunny': '晴', 'Clear': '晴', 'Partly cloudy': '多云', 'Cloudy': '阴',
            'Overcast': '阴', 'Mist': '雾', 'Fog': '雾', 'Freezing fog': '冻雾',
            'Patchy rain nearby': '局部小雨', 'Patchy rain possible': '局部小雨',
            'Patchy light rain': '零星小雨', 'Patchy light drizzle': '零星毛毛雨',
            'Light drizzle': '毛毛雨', 'Heavy drizzle': '大毛毛雨',
            'Light rain': '小雨', 'Moderate rain': '中雨', 'Heavy rain': '大雨',
            'Light rain shower': '小阵雨', 'Moderate or heavy rain shower': '中到大阵雨',
            'Torrential rain shower': '大暴雨', 'Light freezing rain': '小冻雨',
            'Moderate or heavy freezing rain': '中到大冻雨', 'Freezing drizzle': '冻毛毛雨',
            'Patchy light rain with thunder': '雷阵雨', 'Moderate or heavy rain with thunder': '雷暴',
            'Thundery outbreaks possible': '雷阵雨', 'Patchy light snow': '零星小雪',
            'Patchy moderate snow': '局部中雪', 'Patchy heavy snow': '局部大雪',
            'Light snow': '小雪', 'Moderate snow': '中雪', 'Heavy snow': '大雪',
            'Blizzard': '暴雪', 'Patchy snow possible': '局部小雪',
            'Patchy light snow with thunder': '雷阵雪', 'Moderate or heavy snow with thunder': '雷暴雪',
            'Light snow showers': '小阵雪', 'Moderate or heavy snow showers': '中到大阵雪',
            'Light sleet': '小冰雨', 'Moderate or heavy sleet': '中到大冰雨', 'Sleet': '雨夹雪',
            'Ice pellets': '冰粒', 'Hail': '冰雹', 'Windy': '大风'
        };
                return map[en] || en;
    },

    // WMO 天气代码 → 中文（open-meteo 接口用）
    weatherCodeZh(code) {
        var map = { 0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '雾', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '冻毛毛雨', 57: '冻毛毛雨', 61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨', 71: '小雪', 73: '中雪', 75: '大雪', 77: '米雪', 80: '小阵雨', 81: '阵雨', 82: '大阵雨', 85: '小阵雪', 86: '阵雪', 95: '雷阵雨', 96: '雷阵雨', 99: '雷暴冰雹' };
        return map[code] || '未知';
    },

    pickFile(target) {

    window._pendingFileTarget = target;
    var fi = $('file-input');
    fi.value = '';
    fi.click();
},

    pickAvatar() {
    window._pendingFileTarget = 'userAvatar';
    var fi = $('file-input');
    fi.value = '';
    fi.click();
},

handleFileChange(e) {
    var target = window._pendingFileTarget;
    if (!target) return;
    var fi = e.target;
    if (!fi.files || fi.files.length === 0) return;

    // 聊天照片：支持一次多选，最多 6 张，逐张存入 IndexedDB 后进入图片草稿。
    if (target === 'chatImage') {
        var picked = Array.prototype.slice.call(fi.files).filter(function(f) { return /^image\//i.test(f.type || ''); });
        if (!picked.length) { app._flash('请选择图片文件'); window._pendingFileTarget = null; fi.value = ''; return; }
        if (picked.length > 6) { app._flash('最多一次发送 6 张图片'); picked = picked.slice(0, 6); }
        picked.forEach(function(file) {
            var reader = new FileReader();
            reader.onload = function(ev) {
                var b64 = ev.target.result;
                var imageId = 'chatimg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '_' + Math.random().toString(36).slice(2, 4);
                app.imageDB.save(imageId, b64).then(function() {
                    app.addChatImageDraft(imageId, b64);
                }).catch(function(err) {
                    console.warn('[照片] 图片保存失败:', err);
                    app._flash('照片保存失败，请重试');
                });
            };
            reader.readAsDataURL(file);
        });
        window._pendingFileTarget = null; fi.value = ''; return;
    }

    var file = fi.files[0];
    var reader = new FileReader();
    reader.onload = function(ev) {
        var b64 = ev.target.result;
        // 头像类：存到 IndexedDB，角色只存 ID
        if (target === 'userAvatar' || target === 'roleAvatar' || target === 'newRoleAvatar' || target === 'caAvatar') {
            var imageId = 'img_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
            app.imageDB.save(imageId, b64).then(function() {
                app._saveAvatarRef(target, imageId);
            }).catch(function(err) {
                console.warn('图片存 IndexedDB 失败:', err);
                app.showModal('提示', '图片保存失败，请重试', '确定');
            });
            fi.value = '';
            window._pendingFileTarget = null;
            return;
        }
        // 背景图：存到 IndexedDB，app.user 只保存图片 ID
if (target === 'bgHome' || target === 'bgChat') {
    var bgId = 'bg_' + target + '_' + Date.now();
    app.imageDB.save(bgId, b64).then(function() {
        app.user[target] = bgId;
        app.saveAll();
        app.applyBackgrounds();
        app.showModal('设置成功', target === 'bgHome' ? '主界面背景已更新 ✨' : '聊天界面背景已更新 ✨', '确定');
    }).catch(function(err) {
        console.warn('背景图存 IndexedDB 失败:', err);
        app.showModal('提示', '背景图片保存失败，请重试', '确定');
    });
}
        window._pendingFileTarget = null;
    };
    reader.readAsDataURL(file);
    fi.value = '';
},

_saveAvatarRef: function(target, imageId) {
    if (target === 'userAvatar') {
        app.user.avatar = imageId;
        app.saveAll();
        app.updateHomeUI();
        app.updatePocketMeTab();
    } else if (target === 'roleAvatar') {
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (role) {
            app._ceWriteCharacter(role.id, function(c) { c.profile.avatar = imageId; });
            app.renderPocketChatList();
            app.renderChatMessages();
            app.openRoleSettings();
        }
        } else if (target === 'newRoleAvatar') {
        app.tempAvatar = imageId;
        var preview = document.getElementById('avatar-preview');
        var placeholder = document.getElementById('avatar-placeholder');
        if (preview && placeholder) {
            app.imageDB.get(imageId).then(function(data) {
                if (data) {
                    preview.src = data;
                    preview.style.display = 'block';
                    placeholder.style.display = 'none';
                }
            }).catch(function() {});
        }
    } else if (target === 'caAvatar') {
        if (app.caCurrentRoleId) {
            app._ceWriteCharacter(app.caCurrentRoleId, function(c) { c.profile.avatar = imageId; });
            app.caRenderProfile();
            app.renderPocketChatList();
            if (app.activeRoleId === app.caCurrentRoleId && app.currentView === 'chat-detail-view') {
                app.renderChatMessages();
            }
        }
    }

    window._pendingFileTarget = null;
},


getClockStr() { var d = new Date(); return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0'); },
    
    // 辅助函数：返回 HH:MM 格式的时间字符串（给主动问候用）
    getHoursMinute: function(date) {
        return date.getHours().toString().padStart(2, '0') + ':' + date.getMinutes().toString().padStart(2, '0');
    },

    
// 普通记忆预算：整条选取，不截断内容；重要节点和用户事实不经过此函数。
_ceBudgetMemoryItems: function(items, maxItems, maxChars, userMessage, recallContext) {
    var arr = (items || []).filter(function(m) { return m && String(m.content || '').trim(); });
    if (!arr.length) return [];
    var stop = { '我们':1,'你们':1,'自己':1,'现在':1,'今天':1,'明天':1,'昨天':1,'知道':1,'觉得':1,'什么':1,'怎么':1,'这个':1,'那个':1,'就是':1,'真的':1,'可以':1,'还是':1,'因为':1,'所以':1,'如果':1,'已经':1,'没有':1,'不要':1,'需要':1 };
    var terms = {};
    function addTerms(text, weight) {
        var parts = String(text || '').match(/[\u4e00-\u9fa5]{2,}|[A-Za-z0-9]{2,}/g) || [];
        parts.forEach(function(part) {
            if (part.length <= 8 && !stop[part]) {
                var wholeScore = Math.min(6, part.length + 1) * weight;
                terms[part] = Math.max(terms[part] || 0, wholeScore);
            }
            for (var i = 0; i < part.length - 1; i++) {
                var gram = part.substr(i, 2);
                if (!stop[gram]) terms[gram] = Math.max(terms[gram] || 0, weight);
            }
        });
    }
    addTerms(userMessage, recallContext ? 4 : 1);
    if (recallContext) {
        addTerms(recallContext.recent, 0.45);
        addTerms(recallContext.summary, 0.2);
    }
    var ranked = arr.map(function(m, index) {
        var text = String(m.content || '');
        if (recallContext) text += ' ' + (Array.isArray(m.keywords) ? m.keywords.join(' ') : '') + ' ' + (Array.isArray(m.relevance) ? m.relevance.join(' ') : '');
        var relevance = 0;
        Object.keys(terms).forEach(function(term) { if (text.indexOf(term) !== -1) relevance += terms[term]; });
        var recency = arr.length > 1 ? index / (arr.length - 1) : 1;
        return { item: m, index: index, chars: text.length, score: relevance * 10 + recency * 3 };
    }).sort(function(a, b) { return b.score - a.score || b.index - a.index; });
    var picked = [], usedChars = 0;
    for (var i = 0; i < ranked.length && picked.length < maxItems; i++) {
        var candidate = ranked[i];
        if (picked.length && usedChars + candidate.chars > maxChars) continue;
        picked.push(candidate);
        usedChars += candidate.chars;
    }
    picked.sort(function(a, b) { return a.index - b.index; });
    return picked.map(function(p) { return p.item; });
},

// 根据不同的 mode 返回角色应该拥有的上下文
// 不改变任何现有数据，只做“读取和拼接”
getMemoryContext: function(mode, role, extraOptions = {}) {
    if (!role) return '';

    var character = app._ceGetCharacter(role.id);
    if (!character) return '';
    var profile = character.profile || {};
    var personality = character.personality || {};
    var userPersona = character.userPersona || {};
    var worldview = character.worldview || {};
    var state = character.state || {};
    var goals = character.goals || {};
    var longTermMemory = Array.isArray(character.longTermMemory) ? character.longTermMemory.filter(function(m) { return m && m.reviewStatus !== 'pending_add'; }) : [];
    var budgetOrdinaryMemory = extraOptions.memoryBudget === true && app._featOn('pk_feat_memory_budget', true);
    var recallContext = null;
    if (budgetOrdinaryMemory && app._featOn('pk_feat_memory_soft_recall', true)) {
        var recentRecall = (app.chats[role.id] || []).filter(function(m) {
            return m && (m.msgType === 'text' || !m.msgType) && m.content && String(m.content.text || '').trim();
        }).slice(-6).map(function(m) { return String(m.content.text || '').trim().slice(0, 200); }).join('\n').slice(-1200);
        var summaryRecall = String((character && character.historySummary) || '').slice(-3000);
        if (recentRecall || summaryRecall) recallContext = { recent: recentRecall, summary: summaryRecall };
    }
    var contextParts = [];

    // Level 0：关系与标签（最高优先级，所有模式都读取）
    if (userPersona.relationshipToCharacter) {
        contextParts.push('【你们的关系】' + userPersona.relationshipToCharacter);
    }
    if (Array.isArray(profile.tags) && profile.tags.length > 0) {
        contextParts.push('【角色标签】' + profile.tags.join('、'));
    }

    // 角色基础资料（年龄/性别/身高/MBTI）
    var _basicInfo = profile.basicInfo;
    if (typeof _basicInfo === 'string') {
        try { _basicInfo = JSON.parse(_basicInfo); } catch(e) { _basicInfo = {}; }
    }
    if (_basicInfo && typeof _basicInfo === 'object') {
        var _basicParts = [];
        if (_basicInfo.age) _basicParts.push('年龄' + _basicInfo.age);
        if (_basicInfo.gender) _basicParts.push('性别' + _basicInfo.gender);
        if (_basicInfo.height) _basicParts.push('身高' + _basicInfo.height);
        if (_basicInfo.mbti) _basicParts.push('MBTI ' + _basicInfo.mbti);
        if (_basicParts.length > 0) {
            contextParts.push('【角色基础资料】' + _basicParts.join('，'));
        }
    }
    // 真名（AI 心里知道，但聊天里要用备注称呼）
    if (profile.realName && String(profile.realName).trim()) {
        contextParts.push('【真名】' + String(profile.realName).trim());
    }

    // Level 0.5：人际关系（角色认识的其他角色）
    var _needRelationLevel = ['pocket', 'letter', 'traces_dialogue'].indexOf(mode) !== -1;
    if (_needRelationLevel) {
        var _rels = Array.isArray(character.relationships) ? character.relationships : [];
        if (_rels.length > 0) {
            var _relLines = [];
            for (var _ri = 0; _ri < _rels.length; _ri++) {
                var _rel = _rels[_ri];
                var _tName = '';
                if (_rel.targetCharacterId) {
                    var _targetChar = app._ceGetCharacter(_rel.targetCharacterId);
                    if (_targetChar && _targetChar.profile) _tName = _targetChar.profile.name || '';
                }
                if (!_tName && _rel.targetName) _tName = _rel.targetName;
                if (!_tName) continue;
                var _line = _tName;
                var _relText = _rel.relationText || '';
                var _relNote = _rel.note || '';
                if (_relText) _line += '（' + _relText + '）';
                if (_relNote && _relNote.indexOf('系统自动生成反向关系') === -1) _line += '：' + _relNote;
                _relLines.push(_line);
            }
            if (_relLines.length > 0) {
                contextParts.push('【人际关系】' + _relLines.join('；'));
            }
        }
    }

    // Level 1：角色核心人设（最高优先级，所有模式都读取）
    if (personality.raw) {
        var _rawPersonality = personality.raw;
        var _hasSections = /【核心】|【日常】|【XP】/.test(_rawPersonality);
        if (_hasSections) {
            var _coreMatch = _rawPersonality.match(/【核心】([\s\S]*?)(?=【日常】|【XP】|$)/);
            var _dailyMatch = _rawPersonality.match(/【日常】([\s\S]*?)(?=【核心】|【XP】|$)/);
            var _xpMatch = _rawPersonality.match(/【XP】([\s\S]*?)(?=【核心】|【日常】|$)/);
            var _personalityParts = [];
            if (_coreMatch && _coreMatch[1].trim()) _personalityParts.push('【核心】' + _coreMatch[1].trim());
            if (_dailyMatch && _dailyMatch[1].trim()) _personalityParts.push('【日常】' + _dailyMatch[1].trim());
            if (extraOptions && extraOptions.xpMode && _xpMatch && _xpMatch[1].trim()) _personalityParts.push('【XP】' + _xpMatch[1].trim());
            contextParts.push('【角色设定】\n' + _personalityParts.join('\n'));
        } else {
            contextParts.push('【角色设定】\n' + _rawPersonality);
        }
    }

    // Level 1.5：专属说话风格（独立层，紧跟角色设定，优先级最高，决定他“怎么说话”）
    var _styleRaw = (character.speechStyle && character.speechStyle.raw) ? String(character.speechStyle.raw).trim() : '';
    if (_styleRaw) {
        contextParts.push(
            '【你的专属说话风格】\n' +
            _styleRaw +
            '\n以上是你本人的说话方式，每一条回复的语气、句式、称呼、标点和用词都必须严格贴合，并贴近下方样例台词的节奏；如果它和后面的通用聊天格式或全局文风在“语气、用词、称呼”上冲突，一律以你的专属说话风格为准（通用格式只管“手机聊天、分条发送、不写旁白”这类形式，不改变你的语气）。'
        );
    }

    // Level 2：长期记忆（经历 / 重要节点 / 喜好 / 用户事实 分层读）
    var needLevel2 = ['pocket', 'traces_dialogue', 'traces_article', 'letter'].indexOf(mode) !== -1;
    if (needLevel2) {
        var memoriesText = '';

        // 经历：手动加的/迁移的 → 全读；聊天产生的 → 只读最近 5 条
        var _manualSources = ['manual', 'legacy_migration'];
        var _expAll = longTermMemory.filter(function(m) {
            return m && Array.isArray(m.categories) && m.categories.indexOf('character_experience') !== -1;
        });
        var _expManual = _expAll.filter(function(m) { return _manualSources.indexOf(m.source) !== -1; });
        var _expRuntime = _expAll.filter(function(m) { return _manualSources.indexOf(m.source) === -1; })
            .sort(function(a, b) {
                var ta = a.time || a.createdAt || a.updatedAt;
                var tb = b.time || b.createdAt || b.updatedAt;
                if (!ta && !tb) return 0;
                if (!ta) return 1;
                if (!tb) return -1;
                return tb - ta;
            })
            .slice(0, 5);
        var _experiences = _expManual.concat(_expRuntime);
        if (budgetOrdinaryMemory) _experiences = app._ceBudgetMemoryItems(_experiences, 6, 1600, extraOptions.userMessage, recallContext);

        // 重要节点：最近 10 条
        var _importantCats = ['important_event', 'promise', 'goal_event', 'relationship_event'];
        var _importantNodes = longTermMemory.filter(function(m) {
            return m && Array.isArray(m.categories) && m.categories.some(function(c) { return _importantCats.indexOf(c) !== -1; });
        }).slice(-10);

        // 喜好：最近 10 条
        var _preferences = longTermMemory.filter(function(m) {
            return m && Array.isArray(m.categories) && m.categories.indexOf('preference') !== -1;
        }).slice(-10);
        if (budgetOrdinaryMemory) _preferences = app._ceBudgetMemoryItems(_preferences, 6, 1200, extraOptions.userMessage, recallContext);

        // 用户事实：最近 10 条
        var _userFacts = longTermMemory.filter(function(m) {
            return m && Array.isArray(m.categories) && m.categories.indexOf('user_related_fact') !== -1;
        }).slice(-10);

        if (_experiences.length > 0) {
            memoriesText += '\n【经历】\n' + _experiences.map(function(e, i) { return (i+1) + '、' + (e.content || ''); }).join('\n');
        }
        if (_importantNodes.length > 0) {
            memoriesText += '\n【重要节点】\n' + _importantNodes.map(function(e, i) { return (i+1) + '、' + (e.content || ''); }).join('\n');
        }
        if (_preferences.length > 0) {
            memoriesText += '\n【喜好】\n' + _preferences.map(function(e, i) { return (i+1) + '、' + (e.content || ''); }).join('\n');
        }
        if (_userFacts.length > 0) {
            memoriesText += '\n【关于你的事实】\n' + _userFacts.map(function(e, i) { return (i+1) + '、' + (e.content || ''); }).join('\n');
        }
        if (memoriesText) {
            contextParts.push('【长期记忆】' + memoriesText);
        }
    }

    // Level 4：生活层（心情 / 烦恼 / 内心独白）
    var needLevel4 = ['pocket', 'letter', 'traces_dialogue'].indexOf(mode) !== -1;
    if (needLevel4) {
        var lifeText = '';
        if (state.mood) lifeText += '，心情：' + state.mood;
        if (state.concern) lifeText += '，烦恼：' + state.concern;
        if (lifeText) {
            contextParts.push('【近期状态】' + lifeText.substring(1));
        }
        if (state.innerThought) {
            contextParts.push('【内心独白】' + state.innerThought);
        }
        // 关系阶段+感情浓度+此刻最强需求（只此一小行，身体其余指标不进对话）
        var _vitalsLine = app._ceVitalsContextLine(role);
        if (_vitalsLine) contextParts.push(_vitalsLine);
        var activeGoals = app._ceGoals(role);
        if (activeGoals.length > 0) {
            var goalsText = activeGoals.slice(0, 3).map(function(g, i) {
                return (i+1) + '、' + (g && typeof g === 'object' ? (g.content || '') : g);
            }).join('；');
            if (goalsText) contextParts.push('【近期目标】' + goalsText);
        }
    }

    // Level 5：用户人设
    var needLevel5 = ['pocket', 'traces_dialogue', 'traces_article', 'letter'].indexOf(mode) !== -1;
    if (needLevel5) {
        var personaId = userPersona.personaId || app.activePersonaId || 'preset_default_persona';
        var activePersona = app.personas.find(function(p) { return p.id === personaId; });
        if (activePersona && activePersona.desc && activePersona.desc.trim()) {
            contextParts.push('【用户人设】' + activePersona.desc.trim());
        }
    }

    // Level 6：世界书
    var needLevel6 = ['pocket', 'traces_dialogue', 'traces_article', 'letter'].indexOf(mode) !== -1;
    if (needLevel6) {
        var worldbookId = worldview.worldbookId || app.activeWorldbookId || 'wb_default';
        var activeWorldbook = app.worldbooks.find(function(w) { return w.id === worldbookId; });
        if (activeWorldbook && activeWorldbook.desc && activeWorldbook.desc.trim()) {
            contextParts.push('【世界观】' + activeWorldbook.desc.trim());
        }
    }

    // Level 7：前置剧情
    if (extraOptions.contextSummary && extraOptions.contextSummary.trim()) {
        contextParts.push('【前置剧情】' + extraOptions.contextSummary.trim());
    }

    // Level 8：通用文风（最低优先级，只做兜底润色，不得覆盖角色专属说话风格）
    var _activeStyle = app.customStyles.find(function(s) { return s.id === app.activeStyleId; });
    if (_activeStyle && _activeStyle.desc && _activeStyle.desc.trim()) {
        contextParts.push('【通用文风参考（仅在不与你的专属说话风格冲突时参考，绝不改变你本人的语气、称呼和用词）】' + _activeStyle.desc.trim());
    }

    // Level 9：嘿咻模式（skipXp 时不并入基础层，由 L2 场景段单独携带）
    if (extraOptions && extraOptions.xpMode === true && !extraOptions.skipXp) {
        var _activeXp = app.xpModeTemplates.find(function(t) { return t.id === app.activeXpModeId; });
        if (_activeXp && _activeXp.desc && _activeXp.desc.trim()) {
            contextParts.push('【嘿咻模式】\n' + _activeXp.desc.trim());
        }
    }

    if (app.debugMemory) {
        console.log('[记忆上下文] mode=' + mode, contextParts);
    }

    if (contextParts.length === 0) return '';
    return contextParts.join('\n\n');
},
getSyncPocketCardsSummary: function(role, userMessage) {
    if (!role || !userMessage) return '';
    var roleId = role.id;
    var tracesKey = 'role_' + roleId;
    var tracesData = this.tracesData[tracesKey];
    if (!tracesData || !tracesData.cards || tracesData.cards.length === 0) return '';
    
    // 筛选要进 AI 的卡片：长期 + 短期（IF 线不进）
    var syncCards = tracesData.cards.filter(function(card) {
        if (!card || !card.summary || !card.summary.trim()) return false;
        var t = card.memoryType;
        if (t === 'if') return false;
        if (t === 'long' || t === 'short') return true;
        // 老卡片（无 memoryType）：按 syncPocket 判断，兼容旧数据
        return card.syncPocket === true;
    });
    if (syncCards.length === 0) return '';
    
    // 关键词匹配：把用户消息拆成词（按空格、中文标点分割）
    var words = userMessage.split(/[，,。、！!？?；;\s]+/).filter(function(w) { return w.length > 0; });
    if (words.length === 0) {
        // 如果没有有效词，只取最新2张
        var latest = syncCards.slice(-2);
        var result = '【共同经历】\n';
        for (var i = 0; i < latest.length; i++) {
            result += '· ' + latest[i].summary + '\n';
        }
        return result;
    }
    
    // 计算每张卡片的匹配分数
    var scored = syncCards.map(function(card) {
        var text = (card.title || '') + ' ' + (card.summary || '');
        var score = 0;
        for (var j = 0; j < words.length; j++) {
            if (text.indexOf(words[j]) !== -1) {
                score += 1;
            }
        }
        return { card: card, score: score };
    });
    
    // 按分数降序排列，取前2张
    scored.sort(function(a, b) { return b.score - a.score; });
    var topCards = scored.slice(0, 2).filter(function(item) { return item.score > 0; });
    
    // 如果没有任何匹配，取最新2张
    if (topCards.length === 0) {
        var latestFallback = syncCards.slice(-2);
        var resultFallback = '【共同经历】\n';
        for (var k = 0; k < latestFallback.length; k++) {
            resultFallback += '· ' + latestFallback[k].summary + '\n';
        }
        return resultFallback;
    }
    
    var output = '【共同经历】\n';
    for (var m = 0; m < topCards.length; m++) {
        output += '· ' + topCards[m].card.summary + '\n';
    }
    return output;
},

// 头像下拉活动栏内容：听歌/通话等真实活动
renderActivityPanel: function() {
    var el = document.getElementById('avatar-activity-content');
    if (!el) return;
    var acts = [];
    // 一起听歌
    var now = this.musicNow ? this.musicNow() : null;
    if (now && now.together) {
        acts.push({
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v10"/><circle cx="6" cy="18" r="2.4"/><circle cx="16" cy="16" r="2.4"/></svg>',
            label: now.playing ? '正在一起听歌' : '一起听歌已暂停',
            main: now.title || '未命名',
            sub: now.artist || ''
        });
    }
    if (!acts.length) {
        el.className = 'activity-panel-empty';
        el.innerHTML = '目前没有正在进行的活动。';
        return;
    }
    el.className = '';
    el.innerHTML = acts.map(function(a){
        return '<div style="display:flex;align-items:center;gap:12px;margin-top:13px;padding:12px 13px;border-radius:15px;background:rgba(120,160,140,.12);">' +
            '<div style="width:38px;height:38px;flex:none;border-radius:11px;background:rgba(255,255,255,.5);color:#5a7868;display:flex;align-items:center;justify-content:center;">'+a.icon.replace('<svg','<svg style="width:20px;height:20px;"')+'</div>' +
            '<div style="min-width:0;flex:1;"><div style="font-size:11px;color:#7a9a8a;">'+a.label+'</div>' +
            '<div style="font-size:14px;color:var(--text-main);font-weight:500;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(a.main)+'</div>' +
            (a.sub?'<div style="font-size:11px;color:var(--text-sub);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(a.sub)+'</div>':'')+'</div>' +
        '</div>';
    }).join('');
},

// 一起听歌状态摘要（只在「一起听」且当前对象就是该角色时注入；只给当前一句歌词，省 token）
getMusicStatusSummary: function(role, userMessage) {
    if (!role || !this.music) return '';
    var songs = this.music.songs || [];
    var now = this.musicNow ? this.musicNow() : null;
    var togetherId = now ? now.together : null;

    // 正在和该角色一起听：给当前歌 + 当前歌词
    if (togetherId && String(togetherId) === String(role.id)) {
        var songName = now.title || '未命名';
        var artist = now.artist || '';
        var lines = ['【一起听歌】'];
        lines.push('你和对方正在一起听《' + songName + '》' + (artist ? '（' + artist + '）' : '') + '。');
        if (now.lyric) lines.push('当前唱到：' + now.lyric);
        lines.push('可以自然地聊这首歌、跟着哼、分享听歌的感受；像真人一起听歌那样，不要刻意播报歌名。想切歌就另起一行写 [听歌]编号。');
        return lines.join('\n');
    }

    // 没在一起听、曲库有歌：给简短曲库清单 + 发起格式（只在想听歌、聊到音乐、或符合当前场景时用，不要滥用）
    if (songs.length && /歌|音乐|听|曲|唱|播放|旋律/.test(userMessage || '')) {
        var list = songs.slice(0, 10).map(function(s, i){
            return (i+1) + '.' + (s.title || '未命名');
        }).join(' ');
        var more = songs.length > 10 ? '（等' + songs.length + '首）' : '';
        return '【一起听歌】\n' +
            '你可以在想听歌、聊到音乐、或气氛合适时，主动邀请对方一起听：单独一行写 [听歌]编号（或歌名）。\n' +
            '曲库：' + list + more + '\n' +
            '选符合你的人设或当下气氛的歌，不要为了用而用，发起后不要再用文字解释这条标记。';
    }
    return '';
},

_formatStructuredChatEventForAI: function(m) {
    if (!m) return '';
    var c = m.content || {};
    var isUser = (m.sender === 'user' || m.type === 'user');
    var actor = isUser ? '用户' : '角色';
    if (m.msgType === 'invite' || c.inviteText !== undefined) {
        var st = c.inviteStatus || 'pending';
        var result = st === 'accepted' ? (isUser ? '角色已答应' : '用户已答应')
            : st === 'declined' ? (isUser ? '角色已婉拒' : '用户已婉拒')
            : st === 'error' ? '系统未能确认邀约结果' : '等待回应';
        return '【线下见面邀约事件】' + actor + '发起邀约；文案：' + (c.inviteText || '未填写') + '；结果：' + result + '。这是已发生的邀约事件，不要把它当作普通文字消息，也不要自行改写结果。';
    }
    if (m.msgType === 'packet' || m.packet || c.packetAmount !== undefined) {
        var p = m.packet || c;
        var amount = p.amount !== undefined ? p.amount : p.packetAmount;
        var note = p.note || p.packetNote || '红包';
        var stp = p.status || p.packetStatus || 'sent';
        var resultP = stp === 'accepted' ? (isUser ? '角色已收下' : '用户已领取')
            : stp === 'rejected' ? (isUser ? '角色已退回' : '用户已退回') : '尚未处理';
        return '【红包事件】' + actor + '发出红包；金额：' + (amount === undefined ? '未记录' : amount) + '元；备注：' + note + '；结果：' + resultP + '。不要重复发送或假装再次收到这个红包。';
    }
    return '';
},

// 剥离 TTS 语音标签：<#0.3#>、(laughs)/(sighs) 等。这些标签只允许出现在"生成语音"那一次独立请求里，
// 绝不允许出现在文字气泡、历史上下文或聊天记录里。
_stripTtsTags: function(text) {
    var t = String(text == null ? '' : text);
    t = t.replace(/<#\s*[\d.]+\s*#>/g, '');
    var emo = '(?:laughs|chuckle|sighs?|gasps|groans|sniffs|breath|inhale|exhale|pant|emm|clear-throat|humming)';
    t = t.replace(new RegExp('\\(\\s*' + emo + '\\s*\\)', 'gi'), '');
    t = t.replace(new RegExp('（\\s*' + emo + '\\s*）', 'gi'), '');
    // 中文的"语速/停顿/语气"等语音指令（模型偶尔会自己写进文字）
    t = t.replace(/[（(]\s*(?:语速|停顿|语气|声音|哽咽|轻声|沉默|放慢|放快|放慢语速|放缓语速|长停|短停)[^）)]{0,12}\s*[）)]/g, '');
    t = t.replace(/[ \t]{2,}/g, ' ');
    return t.trim();
},
// 单条消息 → 发给模型的文本（旧历史路径与水位/摘要路径共用，保证两条路径对同一条消息输出一致；不含按位置的条数截断）
_formatHistoryLineText: function(m) {
    var c = m.content || {};
    var isUser = (m.sender === 'user' || m.type === 'user');
    var quoteRole = isUser ? 'user' : 'ai';
    var text = '';
    var structured = app._formatStructuredChatEventForAI(m);
    if (structured) {
        text = structured;
    } else if (m.msgType === 'packet' || m.packet) {
        var packetData = c || m.packet;
        var amount = packetData.packetAmount || packetData.amount || '';
        var note = packetData.packetNote || packetData.note || '转账';
        var who = isUser ? '你' : '对方';
        var pStatus = packetData.packetStatus || packetData.status || 'sent';
        var statusText = pStatus === 'accepted' ? '（已被收下）' : (pStatus === 'rejected' ? '（已被退回）' : '');
        text = '[' + who + '发红包] ' + note + ' ' + amount + '元' + statusText;
    } else if (m.msgType === 'location' || m.location) {
        var locData = c || m.location;
        var name = locData.locationName || locData.name || '未知地点';
        var locNote = locData.locationNote || locData.note || '';
        var locWho = isUser ? '你' : '对方';
        text = '[' + locWho + '发地点] ' + name + (locNote ? '（' + locNote + '）' : '');
    } else if (m.msgType === 'music' || m.music) {
        var md = m.music || c;
        var mWho = isUser ? '你邀请对方一起听' : '对方邀请你一起听';
        text = '[' + mWho + '] ' + (md.songTitle || '一首歌') + (md.songArtist ? '（' + md.songArtist + '）' : '');
    } else if (m.msgType === 'image') {
        var imgWho = isUser ? '你发了一张图片' : '对方发了一张图片';
        var imgDesc = (c && c.desc) ? c.desc : '';
        text = '[' + imgWho + ']' + (imgDesc ? '：' + imgDesc : '（没能识别出图片内容，不要猜测图里有什么）');
        if (c && c.pending) text = '[对方正在拍一张照片，还没拍完]';
        else if (c && c.failed) text = '[对方想拍一张照片，但没拍成]';
    } else if (m.msgType === 'voice' && c && c.text) {
        text = '[语音] ' + c.text;
    } else if (m.msgType === 'sticker') {
        var sd = c || {};
        var sWho = isUser ? '你发了表情包' : '对方发了表情包';
        var sMeaning = '';
        if (sd.stickerId) {
            var sMeta = app.getStickerMeta().find(function(x) { return x.id === sd.stickerId; });
            if (sMeta) sMeaning = sMeta.meaning || '';
        }
        text = '[' + sWho + ']' + (sMeaning ? '（' + sMeaning + '）' : '');
    } else {
        text = c.text || m.text || '';
        text = app._stripTtsTags(text);
        text = text.replace(/（[^）]{6,}）/g, '');
        text = text.replace(/\([^)]{6,}\)/g, '');
    }
    if (text && c && c.quote) text = app._quoteNote(quoteRole, c.quote) + text;
    return text;
},

getCleanedHistory: function(role, maxCount = 20, userMessage, opts) {
    if (!role || !app.chats[role.id]) return [];
    var rawMsgs = app.chats[role.id] || [];
    var validMsgs = rawMsgs.filter(function(m) {
        if (m.msgType === 'voice' && !m.content?.text) return false;
        // 系统类消息不进入发给模型的历史：状态气泡、系统事件、通话记录、sender=system
        if (m.msgType === 'state_update' || m.msgType === 'system_event' || m.msgType === 'call_record') return false;
        if (m.sender === 'system') return false;
        return true;
    });
    // 步骤四：水位压缩路径（仅 pocketchat 分层路径经 opts.useWater 开启）；正式角色默认开启，可用 pk_feat_hist_water=0 回退旧逻辑。
    var _forceWater = app._histIsTestRole(role);
    var useWater = opts && opts.useWater && (_forceWater || app._featOn('pk_feat_hist_water', true));
    if (useWater) {
        var wc = app._ceGetCharacter(role.id);
        var wcfg = app._histWaterConfig(role);
        var wFails = Number(wc && wc.historyCompressFails) || 0;
        var wAfterTs = Number(wc && wc.historyBoundary) || 0;
        var wKept = app._histCollectAfter(role, wAfterTs);
        var wTokens = wKept.reduce(function(s, m) { return s + app._histTokensOf(m.content); }, 0);
        // 兜底：连续失败 3 次且原文超硬上限 1.5 倍，本轮临时回退旧的 60 条逐条截断（不改任何数据）
        var wFallbackOld = wFails >= 3 && wTokens > wcfg.hard * 1.5;
        if (!wFallbackOld) {
            // 发送侧封顶：边界后原文超硬上限时，本次只发最近、不超过硬上限 token 的部分（不改任何数据），其余等后台压缩
            var wSend = wKept;
            if (wTokens > wcfg.hard) {
                var wAcc = 0; wSend = [];
                for (var wi = wKept.length - 1; wi >= 0; wi--) {
                    var wt = app._histTokensOf(wKept[wi].content);
                    if (wAcc + wt > wcfg.hard && wSend.length) break;
                    wAcc += wt; wSend.unshift(wKept[wi]);
                }
            }
            var wCleaned = wSend.map(function(m) { return { role: m.role, content: m.content, _timelineTs: m.ts }; });
            var wSummary = app._histSummaryEntry(role);
            var wResult = [];
            if (wSummary) wResult.push(wSummary);
            return wResult.concat(wCleaned);
        }
    }
    var recentMsgs = validMsgs.slice(-maxCount);
    var cleaned = [];
    for (var i = 0; i < recentMsgs.length; i++) {
        var m = recentMsgs[i];
        var roleType = (m.sender === 'user' || m.type === 'user') ? 'user' : 'assistant';
        var content = app._formatHistoryLineText(m);
        // 旧路径独有：纯文本按位置截断（最近 5 条全保留；6~30 条 500 字；更早 60 字）；其它类型与结构化事件不截断
        var isStructured = !!app._formatStructuredChatEventForAI(m);
        var isTyped = isStructured
            || m.msgType === 'packet' || m.packet
            || m.msgType === 'location' || m.location
            || m.msgType === 'music' || m.music
            || m.msgType === 'image'
            || (m.msgType === 'voice' && m.content && m.content.text)
            || m.msgType === 'sticker';
        if (content && !isTyped) {
            var isLast5 = i >= recentMsgs.length - 5;
            var isLast30 = i >= recentMsgs.length - 30;
            if (!isLast5) {
                var cap = isLast30 ? 500 : 60;
                if (content.length > cap) content = content.substring(0, cap) + '……';
            }
        }
        if (content) {
            cleaned.push({ role: roleType, content: content, _timelineTs: Number(m.ts) || 0 });
        }
    }

    // 瞬息卡片：默认混入历史（其它场景保持旧行为）；仅 pocketchat 分层路径传 includeCards:false，
    // 卡片改由本轮参考块携带（见 app._pickTraceCards / app._buildReferenceBlock），避免重复。
    if (!opts || opts.includeCards !== false) {
        var pickedHistoryCards = app._pickTraceCards(role, userMessage);
        pickedHistoryCards.forEach(function(card) {
            cleaned.push({ role: 'assistant', content: card.text, _timelineTs: card.ts || 0 });
        });
    }
    cleaned.sort(function(a, b) {
        // 无时间的旧记录不冒充精确时间，放在最后并在内容中明确标注。
        if (!a._timelineTs && !b._timelineTs) return 0;
        if (!a._timelineTs) return 1;
        if (!b._timelineTs) return -1;
        return a._timelineTs - b._timelineTs;
    });
    return cleaned.map(function(item) { return { role: item.role, content: item.content }; });
},

    // 不再写死通用路人腔打样（会把角色拉成普通网友）。
    // 语气示范统一由 getMemoryContext 的【你的专属说话风格】里的"样例台词"承担；
    // 没有填样例时返回空，让真实对话历史本身成为示范，绝不插入假消息。
getFewShotExamples: function(role) {
    if (role && role.id) {
        var character = app._ceGetCharacter ? app._ceGetCharacter(role.id) : null;
        var _sr = character && character.speechStyle && character.speechStyle.raw;
        if (_sr && /样例台词|样例|台词/.test(String(_sr))) {
            // 样例台词已在 system 的说话风格层展示，这里不再作为伪消息插入，避免污染真实对话序列。
            return [];
        }
    }
    return [];
},

splitIntoShortMessages: function(text) {
    if (!text) return [];
    var sentences = text.match(/[^。！？!?]+[。！？!?]/g);
    if (!sentences) return [text];
    var result = sentences.map(function(s) {
        return s.trim().replace(/。$/, '');
    }).filter(function(s) { return s.length > 0; });
    if (result.length === 0) return [text];
    return result.slice(0, 5);
},

    // ===== 步骤三：分层调用 / 缓存断点 / 调用日志（数据层，不做界面）=====
    // 开关：localStorage 标记，缺省开启；'0'/'false' 关闭。不提供界面入口。
    _featOn: function(key, def) {
        try { var v = localStorage.getItem(key); if (v === null) return def; return v !== '0' && v !== 'false'; }
        catch (e) { return def; }
    },
    // Claude 系列判定：仅按 model 名含 claude（忽略大小写）；pk_cache_force：1 强制开 / -1 强制关 / 0 自动
    _isClaudeModel: function(cfg) {
        var force = 0;
        try { force = Number(localStorage.getItem('pk_cache_force')) || 0; } catch (e) {}
        if (force === 1) return true;
        if (force === -1) return false;
        return String((cfg && cfg.model) || '').toLowerCase().indexOf('claude') !== -1;
    },
    // L2 场景段：嘿咻模板（开关开才带）；从基础层拆出，切换它只让 L2 失效
    _xpLayerText: function(role) {
        if (!role || !role.id || app.xpModeActive[role.id] !== true) return '';
        var tpl = app.xpModeTemplates.find(function(t) { return t.id === app.activeXpModeId; });
        if (tpl && tpl.desc && tpl.desc.trim()) return '【嘿咻模式】\n' + tpl.desc.trim();
        return '';
    },
    // 瞬息卡片选取（从 getCleanedHistory 迁出）：过滤 + 关键词打分，最多 2 张
    _pickTraceCards: function(role, userMessage) {
        var traceData = app.tracesData && app.tracesData['role_' + role.id];
        var cards = traceData && Array.isArray(traceData.cards) ? traceData.cards.slice() : [];
        cards = cards.filter(function(card) {
            if (!card || !card.summary || !String(card.summary).trim()) return false;
            if (card.memoryType === 'if') return false;
            if (card.memoryType === 'long' || card.memoryType === 'short') return true;
            return card.syncPocket === true;
        });
        var words = String(userMessage || '').split(/[，,。、！!？?；;\s]+/).filter(function(w) { return w.length > 0; });
        var scoredCards = cards.map(function(card) {
            var text = String(card.title || '') + ' ' + String(card.summary || '');
            var score = 0;
            words.forEach(function(word) { if (text.indexOf(word) !== -1) score++; });
            return { card: card, score: score, ts: Number(card.timestamp) || 0 };
        });
        scoredCards.sort(function(a, b) {
            if (words.length && a.score !== b.score) return b.score - a.score;
            return b.ts - a.ts;
        });
        var picked = scoredCards.filter(function(item) { return !words.length || item.score > 0; }).slice(0, 2);
        if (!picked.length) picked = scoredCards.slice(0, 2);
        return picked.map(function(item) {
            var card = item.card;
            var dateText = item.ts ? new Date(item.ts).toLocaleString() : '时间未记录';
            var kind = card.memoryType === 'long' ? '长期共同经历' : (card.memoryType === 'short' ? '短期共同经历' : '共同经历');
            var text = '【瞬息记录｜' + kind + '｜' + dateText + '｜非聊天原话】' + (card.title ? card.title + '：' : '') + card.summary;
            return { id: card.id || ('card_' + item.ts), type: 'trace_card', text: text, ts: item.ts };
        });
    },
    // 引用功能固定说明句（留 L1）；候选列表走参考块
    _QUOTE_RULE_TEXT: '【引用功能】\n只有当你这条回复确实是在回应下面某一句旧话、需要把话题接回它时，才在回复最开头单独写一行 [引用:序号]（序号对应下面列表）。\n如果只是顺着对方现在这句话正常往下聊，就不要引用。引用的内容必须和你接下来要说的话直接相关，严禁为了用而随便选一句。',
    _CONTINUITY_RULE_TEXT: '【连续对话要求】\n这是你和对方正在进行的连续对话，不是第一次见面，也不是各说各的。\n回复前先接住对方上一条、以及最近几条的内容：对方提过的事情、情绪、约定和问题都要顺着接；不要重复已经说过的话，不要凭空换话题、跳情绪。\n当"通用规则或格式"和"你们实际聊过的内容"冲突时，以你们真实发生过的对话为准。',
    // 本轮参考块各小节（每轮动态，不进 system、不写入 chats）
    _buildReferenceSections: function(role, userMessage, extra) {
        var sections = [];
        var timeCtx = app.buildTimeContext(role);
        if (timeCtx) sections.push({ type: 'time', text: timeCtx });
        if (extra && extra.tempRules) sections.push({ type: 'tempRules', text: extra.tempRules });
        var music = app.getMusicStatusSummary(role, userMessage);
        if (music) sections.push({ type: 'music', text: music });
        // 触发一次候选计算以填充 _aiQuoteMap/_aiQuoteKw（事后校验依赖），候选列表进参考块
        app._aiQuoteCandidatesPrompt(role, userMessage);
        if (app._aiQuoteLines) sections.push({ type: 'quote', text: '可引用的用户消息：\n' + app._aiQuoteLines });
        var cards = app._pickTraceCards(role, userMessage);
        if (cards.length) sections.push({ type: 'cards', text: cards.map(function(c) { return c.text; }).join('\n'), items: cards });
        return sections;
    },
    _buildReferenceBlock: function(role, userMessage, extra) {
        var sections = app._buildReferenceSections(role, userMessage, extra);
        if (!sections.length) return { block: '', sections: [] };
        var body = sections.map(function(s) { return s.text; }).join('\n\n');
        var block = '<本轮参考>\n仅供参考，不是用户说的话。\n' + body + '\n</本轮参考>';
        return { block: block, sections: sections };
    },
    // 分层 prompt：l1 常驻核心 / l2 场景段。本阶段仅 chat 接入，其它场景不接入。
    _buildLayeredPrompt: function(scene, role, extra) {
        var l1Parts = [];
        var base = app.buildBaseContext(role, {
            xpMode: false, skipXp: true,
            memoryBudget: true,
            userMessage: extra && extra.userMessage || ''
        });
        if (base) l1Parts.push(base);
        var slimChatRules = app._featOn('pk_feat_prompt_slim', true);
        l1Parts.push(slimChatRules ? app._sceneRules_chatSlim() : app._sceneRules_chat());
        if (app._featOn('pk_feat_ai_call_intent', true)) {
            l1Parts.push('【来电意图】如果用户在当前消息里明确要求你此刻主动给他打电话，只输出[来电]，不要输出其他文字。只是聊到电话、询问想不想打、约定以后打，或拒绝打电话，都不是来电指令，按普通聊天回复。');
        }
        l1Parts.push(app._CONTINUITY_RULE_TEXT);
        if (app._featOn('pk_feat_memory_soft_recall', true) && /上次|之前|以前|还记得|记得.*吗|我说过|我提过|我们的约定|那件事/.test(extra && extra.userMessage || '')) {
            l1Parts.push('【往事回想】记忆候选只在你能确认与当前话题对应时才使用；线索不足就坦白说记不清，或温和地问一句，禁止编造共同经历或假装已经想起来。');
        }
        var sticker = app.getStickerSummary();
        if (sticker) l1Parts.push(sticker);
        l1Parts.push(app._QUOTE_RULE_TEXT);
        var l1 = l1Parts.filter(Boolean).join('\n\n').trim();
        var l2 = app._xpLayerText(role);
        return { l1: l1, l2: l2 };
    },
    // 组装 system 消息：Claude 且缓存开关开 → 块数组 + cache_control；否则保持字符串、无缓存字段
    _buildSystemMessages: function(layered, useCache) {
        if (!useCache) {
            var plain = [layered.l1];
            if (layered.l2) plain.push(layered.l2);
            return [{ role: 'system', content: plain.filter(Boolean).join('\n\n') }];
        }
        var blocks = [];
        if (layered.l1) blocks.push({ type: 'text', text: layered.l1, cache_control: { type: 'ephemeral' } });
        if (layered.l2) blocks.push({ type: 'text', text: layered.l2, cache_control: { type: 'ephemeral' } });
        return [{ role: 'system', content: blocks }];
    },
    // 去掉缓存字段（报错兜底重试用）：system content 数组 → 字符串，删除 cache_control
    _stripCacheFromMessages: function(msgs) {
        return msgs.map(function(m) {
            if (m.role !== 'system') return m;
            if (Array.isArray(m.content)) {
                var text = m.content.map(function(b) { return b && b.text; }).filter(Boolean).join('\n\n');
                return { role: 'system', content: text };
            }
            return m;
        });
    },
    // 调用日志：只存字符数与条目 id/类型，不存正文；随 characterEngine 落盘，上限 200 条环形
    _recordRequestLog: function(entry) {
        try {
            var ce = app.characterEngine;
            if (!ce || !Array.isArray(ce.characters)) return;
            if (!Array.isArray(ce.requestLogs)) ce.requestLogs = [];
            ce.requestLogs.push(entry);
            if (ce.requestLogs.length > 200) ce.requestLogs = ce.requestLogs.slice(-200);
            app._ceSaveEngine();
        } catch (e) { /* 日志失败不影响发消息 */ }
    },




    // ===== 步骤四：历史压缩（按 token 水位；总开关 pk_feat_hist_water 默认开，不做界面）=====
    // 测试隔离白名单：仅名为该常量的角色强制走测试水位；其它角色默认走正式水位，可用总开关回退旧逻辑
    HIST_TEST_ROLE_NAME: '压缩测试',
    // 调试气泡总开关：默认关闭；不影响历史压缩本身，也不再生成新的压缩调试灰条
    HIST_DEBUG_BUBBLE: false,
    _histIsTestRole: function(role) {
        return app._ceName(role) === app.HIST_TEST_ROLE_NAME;
    },
    // 头像圈与中立提示仅负责可见状态；摘要、边界与聊天原文仍由既有压缩逻辑管理。
    _historyCompressRoleId: null,
    _historyCompressProgress: null,
    _historyCompressNotice: null,
    _updateMemoryProgressRing: function(role) {
        var el = document.getElementById('chat-header-avatar');
        if (!el) return;
        var baseAria = el.getAttribute('data-base-aria');
        if (!baseAria) {
            baseAria = el.getAttribute('aria-label') || '角色头像';
            el.setAttribute('data-base-aria', baseAria);
        }
        var validRole = role && String(role.id) === String(app.activeRoleId);
        var enabled = !!(validRole && (app._histIsTestRole(role) || app._featOn('pk_feat_hist_water', true)));
        var compressing = !!(enabled && app._historyCompressing && String(app._historyCompressRoleId) === String(role.id));
        var pct = 0, ariaState = '';
        if (enabled) {
            if (compressing && app._historyCompressProgress) {
                var p = app._historyCompressProgress;
                pct = p.total ? Math.round((Number(p.done) || 0) / p.total * 100) : 0;
                ariaState = '；记忆压缩 ' + (Number(p.done) || 0) + '/' + p.total;
            } else {
                var c = app._ceGetCharacter(role.id);
                var kept = app._histCollectAfter(role, Number(c && c.historyBoundary) || 0);
                var tokens = kept.reduce(function(sum, m) { return sum + app._histTokensOf(m.content); }, 0);
                pct = Math.max(0, Math.min(100, Math.round(tokens / app._histWaterConfig(role).high * 100)));
                ariaState = '；记忆水位约 ' + pct + '%';
            }
        }
        var ring = el.querySelector('.memory-progress-ring');
        if (enabled && !ring) {
            el.insertAdjacentHTML('beforeend', '<svg class="memory-progress-ring" viewBox="0 0 40 40" aria-hidden="true"><circle class="memory-ring-track" cx="20" cy="20" r="18.5"></circle><circle class="memory-ring-fill" cx="20" cy="20" r="18.5"></circle></svg>');
            ring = el.querySelector('.memory-progress-ring');
        } else if (!enabled && ring) {
            ring.parentNode.removeChild(ring);
            ring = null;
        }
        if (ring) {
            var fill = ring.querySelector('.memory-ring-fill');
            var circumference = 116.24;
            fill.setAttribute('stroke-dasharray', String(circumference));
            fill.setAttribute('stroke-dashoffset', String(circumference * (1 - pct / 100)));
        }
        el.style.setProperty('--memory-progress', String(pct));
        el.classList.toggle('has-memory-ring', enabled);
        el.classList.toggle('is-memory-compressing', compressing);
        el.setAttribute('aria-label', baseAria + ariaState);
    },
    // 同一轮只维护一条中立消息；用户删除后，后续进度更新不会重新创建它。
    _histStatusNotice: function(role, text, createIfMissing) {
        if (!role) return;
        var arr = app.chats[role.id] || (app.chats[role.id] = []);
        var ref = app._historyCompressNotice;
        var m = null;
        if (ref && String(ref.roleId) === String(role.id)) {
            m = arr.find(function(x) { return x.ts === ref.ts && x.msgType === 'state_update' && x.content && x.content.historyNotice; }) || null;
        }
        var created = false;
        if (!m && createIfMissing) {
            m = { type: 'system', sender: 'system', msgType: 'state_update', content: { historyNotice: true, text: text }, ts: Date.now() };
            arr.push(m);
            app._historyCompressNotice = { roleId: role.id, ts: m.ts };
            created = true;
        }
        if (!m) return;
        m.content.text = text;
        app.saveAll();
        if (app.activeRoleId == role.id && (app.currentView === 'chat-detail-view' || app.currentView === 'chat-detail')) {
            if (created || !app._rerenderKeepScroll) app.renderChatMessages();
            else app._rerenderKeepScroll();
        }
    },
    // 调试气泡 debugType 白名单：历史压缩 / 缓存探测。所有喂给模型/记忆/上下文的读取点都应排除它
    _DEBUG_BUBBLE_TYPES: ['hist_compress', 'cache_probe'],
    // 是否为调试气泡（state_update + 白名单标记）；所有喂给模型/记忆/上下文的读取点都应排除它
    _isHistDebugBubble: function(m) {
        return !!(m && m.msgType === 'state_update' && m.content && app._DEBUG_BUBBLE_TYPES.indexOf(m.content.debugType) !== -1);
    },
    // 追加一条压缩调试气泡（仅测试角色）；走现有 state_update 气泡样式，不进模型历史、不参与边界与水位计算
    _histPushDebugBubble: function(role, detail) {
        if (!app.HIST_DEBUG_BUBBLE || !app._histIsTestRole(role)) return;
        if (!app.chats[role.id]) app.chats[role.id] = [];
        app.chats[role.id].push({
            type: 'system',
            msgType: 'state_update',
            content: { debugType: 'hist_compress', text: detail },
            ts: Date.now()
        });
        app.saveAll();
        if (app.activeRoleId == role.id && app.currentView === 'chat-detail-view') app.renderChatMessages();
    },
    // 水位常量：高水位/低水位/摘要上限/硬上限（token）；perChar 为 token≈字符数×系数。白名单角色或 pk_hist_test=1 用测试水位。
    _histWaterConfig: function(role) {
        // 测试模式：白名单角色直接生效；否则 pk_hist_test=1 且写入时间戳距今不超过 2 小时，过期回落正式水位
        var test = app._histIsTestRole(role);
        try {
            if (!test && localStorage.getItem('pk_hist_test') === '1') {
                var at = Number(localStorage.getItem('pk_hist_test_at')) || 0;
                if (!at || Date.now() - at <= 2 * 60 * 60 * 1000) test = true;
            }
        } catch (e) {}
        return test
            ? { high: 600, low: 300, summaryCap: 300, hard: 1500, chunkCap: 400, perChar: 0.9 }
            : { high: 4000, low: 2000, summaryCap: 1000, hard: 12000, chunkCap: 12000, perChar: 0.9 };
    },
    _histTokensOf: function(text) {
        return Math.round(String(text || '').length * app._histWaterConfig().perChar);
    },
    // 摘要条目角色：默认 system，pk_hist_summary_role=user 时切到 user
    _histSummaryRole: function() {
        var r = 'system';
        try { r = localStorage.getItem('pk_hist_summary_role') || 'system'; } catch (e) {}
        return r === 'user' ? 'user' : 'system';
    },
    _histFmtTs: function(ts) {
        var d = new Date(Number(ts) || Date.now());
        function p(n) { return (n < 10 ? '0' : '') + n; }
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    },
    // 单条消息 → 发给模型的文本（委托共用格式化，与旧历史路径同口径）
    _histMsgText: function(m) {
        return app._formatHistoryLineText(m);
    },
    // 收集 boundary 之后的有效原文，按时间升序
    _histCollectAfter: function(role, afterTs) {
        var raw = app.chats[role.id] || [];
        var out = [];
        raw.forEach(function(m) {
            if (m.msgType === 'voice' && !(m.content && m.content.text)) return;
            if (m.msgType === 'state_update' || m.msgType === 'system_event' || m.msgType === 'call_record') return;
            if (m.sender === 'system') return;
            var text = app._histMsgText(m);
            if (!text) return;
            var ts = Number(m.ts) || 0;
            if (afterTs && ts <= afterTs) return;
            var roleType = (m.sender === 'user' || m.type === 'user') ? 'user' : 'assistant';
            out.push({ role: roleType, content: text, ts: ts });
        });
        out.sort(function(a, b) { return a.ts - b.ts; });
        return out;
    },
    // 历史最前的摘要条目（无摘要返回 null）
    _histSummaryEntry: function(role) {
        var c = app._ceGetCharacter(role.id);
        if (!c || !c.historySummary) return null;
        return { role: app._histSummaryRole(), content: '【更早对话摘要（早期已压缩，不是本轮对话）】\n' + c.historySummary };
    },
    // 摘要 system 提示词（{N} 为字符上限）
    _histSummarySystem: function(charCap) {
        return '你在整理角色与用户的一段早期对话，用一段背景摘要代替这段旧对话，供后续聊天参考。请把下面的旧对话（以及上一版摘要）压缩成一段连贯的背景摘要。\n\n' +
            '必须保留：\n' +
            '1. 还没说完、还没了结的话题和约定：承诺、计划、说好要一起做的事；\n' +
            '2. 已经了结的约定或话题，要明确写“已了结”，避免之后被重复提起；\n' +
            '3. 两人关系的变化与当前相处状态；\n' +
            '4. 重要事实：人名、时间、地点、数字、共同经历，以及用户提到的偏好或情况；\n' +
            '5. 角色对用户的了解与印象。\n\n' +
            '不要做：\n' +
            '- 不要编造原文里没有的事；\n' +
            '- 不要保留寒暄、重复语气词和琐碎闲聊；\n' +
            '- 不要写成对话实录，用第三人称概述；\n' +
            '- 不要用“昨天、今天、明天、刚才”这类相对时间，改用具体日期或“当时”；\n' +
            '- 用角色名和用户的称呼指代双方，不要用“我”“你”；\n' +
            '- 不要输出与背景无关的建议、评价或新设定。\n\n' +
            '用中文写，一段或分点均可，控制在 ' + charCap + ' 字以内。只返回摘要正文，不要标题、不要引号、不要解释。';
    },
    // 摘要请求专用超时：覆盖响应头与正文读取，避免一次挂起让全局压缩锁永久占住。
    _ceSummaryJsonRequest: function(cfg, requestOptions, timeoutMs) {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var options = requestOptions || {};
        if (controller) options = Object.assign({}, options, { signal: controller.signal });
        var timer = null;
        return new Promise(function(resolve, reject) {
            timer = setTimeout(function() {
                try { if (controller) controller.abort(); } catch (e) {}
                reject(new Error('history_summary_timeout'));
            }, timeoutMs || 120000);
            Promise.resolve().then(function() {
                return app.requestTextAPI(cfg, options);
            }).then(function(r) {
                return r.json();
            }).then(resolve, reject);
        }).then(function(data) {
            clearTimeout(timer);
            return data;
        }, function(err) {
            clearTimeout(timer);
            throw err;
        });
    },
    // 摘要二次合并压缩：旧摘要 + 超长摘要再压一次
    _ceRecompressSummary: function(cfg, oldSummary, oversized, charCap, w) {
        var sys = app._histSummarySystem(charCap);
        var userPrompt = '【上一版摘要】\n' + (oldSummary || '无') + '\n\n【需要再压缩的摘要】\n' + oversized;
        return app._ceSummaryJsonRequest(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: userPrompt }], temperature: 0.2 })
        }).then(function(d) {
            var t = String((d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
            if (t.length < 50) t = oversized.slice(0, charCap); // 二次仍过短，截断兜底
            if (app._histTokensOf(t) > w.summaryCap) t = t.slice(0, charCap);
            return t;
        });
    },
    // 单次摘要请求（只调接口、不写库）：旧对话 + 上一版摘要 → 新摘要；过短视为失败
    _ceCompressSummaryOnce: function(oldLines, oldSummary, w) {
        var cfg = app.config;
        var charCap = Math.ceil(w.summaryCap / w.perChar);
        var sys = app._histSummarySystem(charCap);
        var userPrompt = '【上一版摘要】\n' + (oldSummary || '无') + '\n\n【待压缩的早期对话】\n' + oldLines;
        return app._ceSummaryJsonRequest(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: userPrompt }], temperature: 0.2 })
        }).then(function(d) {
            var t = String((d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
            if (t.length < 50) throw new Error('summary_too_short'); // 摘要为空或过短视为失败
            var usage = d && d.usage ? d.usage : undefined;
            if (app._histTokensOf(t) > w.summaryCap) {
                return app._ceRecompressSummary(cfg, oldSummary, t, charCap, w).then(function(t2) {
                    return { summary: t2, usage: usage };
                });
            }
            return { summary: t, usage: usage };
        });
    },
    // 单条历史 → 摘要用行文本（带时间戳与称呼）
    _ceFormatHistLine: function(m, roleName, userName) {
        var who = m.role === 'user' ? userName : roleName;
        return '[' + app._histFmtTs(m.ts) + '] ' + who + '：' + m.content;
    },
    // 写库：一轮压缩成功，推进边界并清零失败计数
    _ceApplyCompress: function(role, summary, boundaryTs, oldChars, usage) {
        app._ceWriteCharacter(role.id, function(ch) {
            ch.historySummary = summary;
            ch.historyBoundary = boundaryTs;
            ch.historySummaryAt = Date.now();
            ch.historyCompressFails = 0;
            ch.histWarnNotified = false;
        });
        app._recordRequestLog({
            ts: Date.now(), roleId: role.id, scene: 'chat', callType: 'history_compress',
            segmentChars: { oldChars: oldChars, summaryChars: summary.length },
            boundaryTs: boundaryTs, cache: false, usage: usage
        });
        app.saveAll();
    },
    // 写库：一轮压缩失败，累加失败计数，不推进边界
    _ceRecordCompressFail: function(role, oldChars, boundaryTs, err) {
        app._ceWriteCharacter(role.id, function(ch) {
            ch.historyCompressFails = (Number(ch.historyCompressFails) || 0) + 1;
        });
        app._recordRequestLog({
            ts: Date.now(), roleId: role.id, scene: 'chat', callType: 'history_compress',
            segmentChars: { oldChars: oldChars }, boundaryTs: boundaryTs,
            cache: false, usage: undefined, error: String((err && err.message) || err)
        });
        app.saveAll();
    },
    // 旧段按 token 分块（每块 ≤ chunkCap），保持时间升序
    _ceChunkSeg: function(seg, cap) {
        var chunks = [], cur = [], curTok = 0;
        seg.forEach(function(m) {
            var t = app._histTokensOf(m.content);
            if (cur.length && curTok + t > cap) { chunks.push(cur); cur = []; curTok = 0; }
            cur.push(m); curTok += t;
        });
        if (cur.length) chunks.push(cur);
        return chunks;
    },
    // 分块压缩编排：逐块并入摘要，每块成功才推进一次边界；单块失败最多自动重试 3 次，已成功块不重复压缩
    _ceCompressHistoryChunked: function(role, oldSeg, roleName, userName, w) {
        var chunks = app._ceChunkSeg(oldSeg, w.chunkCap);
        var runningSummary = (app._ceGetCharacter(role.id) || {}).historySummary || '';
        var retryDelays = [5000, 15000, 30000];
        var chain = Promise.resolve();
        app._historyCompressProgress = { roleId: role.id, done: 0, total: chunks.length };
        app._historyCompressNotice = null;
        app._histStatusNotice(role, chunks.length > 1 ? '记忆压缩 · 1/' + chunks.length : '记忆压缩', true);
        app._updateMemoryProgressRing(role);
        chunks.forEach(function(chunk, chunkIndex) {
            chain = chain.then(function() {
                var lines = chunk.map(function(m) { return app._ceFormatHistLine(m, roleName, userName); }).join('\n');
                var boundaryTs = chunk[chunk.length - 1].ts;
                function attempt(attemptIdx) {
                    return app._ceCompressSummaryOnce(lines, runningSummary, w).then(function(res) {
                        app._ceApplyCompress(role, res.summary, boundaryTs, lines.length, res.usage);
                        runningSummary = res.summary;
                        if (app._historyCompressProgress) app._historyCompressProgress.done = chunkIndex + 1;
                        app._histStatusNotice(role, chunkIndex === chunks.length - 1 ? '早期记忆已压缩' : '记忆压缩 · ' + (chunkIndex + 2) + '/' + chunks.length, false);
                        app._updateMemoryProgressRing(role);
                        app._histPushDebugBubble(role, [
                            '【历史压缩成功】',
                            '压缩时间：' + app._histFmtTs(Date.now()),
                            '边界时间：' + app._histFmtTs(boundaryTs),
                            '本次原文条数：' + chunk.length,
                            '摘要字数：' + res.summary.length,
                            '摘要全文：' + res.summary
                        ].join('\n'));
                    }, function(err) {
                        app._ceRecordCompressFail(role, lines.length, boundaryTs, err);
                        app._histPushDebugBubble(role, '【历史压缩失败】原因：' + ((err && err.message) || err));
                        if (attemptIdx < retryDelays.length) {
                            var retryNo = attemptIdx + 1;
                            app._histStatusNotice(role, '记忆压缩未成功 · 自动重试 ' + retryNo + '/3', false);
                            return new Promise(function(resolve) { setTimeout(resolve, retryDelays[attemptIdx]); }).then(function() {
                                app._histStatusNotice(role, chunks.length > 1 ? '记忆压缩 · ' + (chunkIndex + 1) + '/' + chunks.length : '记忆压缩', false);
                                return attempt(attemptIdx + 1);
                            });
                        }
                        app._histStatusNotice(role, '记忆压缩暂未成功 · 下次聊天自动重试', false);
                        throw err; // 中断后续块，已成功块保留；下次聊天从最新边界继续
                    });
                }
                return attempt(0);
            });
        });
        return chain;
    },
    // 测试辅助：按目标清空摘要相关字段（不动聊天原文）；target='all' 或角色 id，返回命中角色数
    _histResetHistory: function(target) {
        var engine = app.characterEngine;
        if (!engine || !Array.isArray(engine.characters)) return 0;
        var fields = ['historySummary', 'historyBoundary', 'historySummaryAt', 'historyCompressFails', 'histWarnNotified'];
        var hit = 0;
        engine.characters.forEach(function(ch) {
            if (!ch) return;
            if (target !== 'all' && String(ch.id) !== String(target)) return;
            fields.forEach(function(f) { delete ch[f]; });
            hit++;
        });
        if (hit) { app._ceSaveEngine(); app.saveAll(); }
        return hit;
    },
    // 后台触发：边界后原文超高水位（或超硬上限）即压缩最旧部分，保留约低水位
    _ceMaybeCompressHistory: function(roleId) {
        var cfg = app.config;
        if (!cfg || !cfg.key || !cfg.url) return;
        if (app._historyCompressing) return;
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        var c = app._ceGetCharacter(roleId);
        if (!role || !c) return;
        if (!app._histIsTestRole(role) && !app._featOn('pk_feat_hist_water', true)) return;
        var w = app._histWaterConfig(role);
        var afterTs = Number(c.historyBoundary) || 0;
        var kept = app._histCollectAfter(role, afterTs);
        var tokens = kept.reduce(function(s, m) { return s + app._histTokensOf(m.content); }, 0);
        // A2：仅测试角色，临界水位（≥高水位 80%）报一条进度气泡；同一段只报一次，压缩成功后重置
        if (app.HIST_DEBUG_BUBBLE && app._histIsTestRole(role) && tokens >= Math.round(w.high * 0.8) && !c.histWarnNotified) {
            var _remain = Math.max(0, w.high - tokens);
            app._histPushDebugBubble(role, [
                '【水位提醒】',
                '当前：约 ' + tokens + ' token / 阈值 ' + w.high + '（剩余 ' + _remain + '）',
                '完整原文条数：' + kept.length
            ].join('\n'));
            app._ceWriteCharacter(roleId, function(ch) { ch.histWarnNotified = true; });
        }
        if (tokens <= w.high && tokens <= w.hard) return;
        var keepTokens = 0, splitIdx = kept.length;
        for (var i = kept.length - 1; i >= 0; i--) {
            keepTokens += app._histTokensOf(kept[i].content);
            if (keepTokens >= w.low) { splitIdx = i; break; }
        }
        var oldSeg = kept.slice(0, splitIdx);
        if (!oldSeg.length) return;
        var roleName = app._ceName(role) || '角色';
        var userName = (app.user && app.user.homeName) || '你';
        app._historyCompressing = true;
        app._historyCompressRoleId = roleId;
        function finishMemoryCompress() {
            app._historyCompressing = false;
            app._historyCompressRoleId = null;
            app._historyCompressProgress = null;
            app._updateMemoryProgressRing(role);
        }
        Promise.resolve().then(function() {
            return app._ceCompressHistoryChunked(role, oldSeg, roleName, userName, w);
        }).then(function() { finishMemoryCompress(); })
            .catch(function() { finishMemoryCompress(); });
    },

    // 基础层：所有场景共享的人设上下文（关系/标签/核心人设/成长人格/印象/状态/用户人设/世界观/时间）
    buildBaseContext: function(role, extraOptions) {
        if (!role) return '';
        return app.getMemoryContext('pocket', role, extraOptions || {});
    },

    // 每分钟都在变的内容（时间、上次聊天）单独成块，拼在提示词最末尾
    buildTimeContext: function(role) {
        if (!role) return '';
        var now = new Date();
        var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
        var weekdays = ['周日','周一','周二','周三','周四','周五','周六'];
        function periodOf(h) {
            if (h < 5) return '凌晨';
            if (h < 8) return '早上';
            if (h < 11) return '上午';
            if (h < 13) return '中午';
            if (h < 18) return '下午';
            if (h < 20) return '傍晚';
            if (h < 23) return '晚上';
            return '深夜';
        }
        var absStr = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' +
            weekdays[now.getDay()] + ' ' + periodOf(now.getHours()) + ' ' +
            pad(now.getHours()) + ':' + pad(now.getMinutes());

        // 距上一条消息：优先取真实对话里最后一条消息的时间戳
        var lastTs = 0;
        var arr = app.chats && app.chats[role.id];
        if (Array.isArray(arr) && arr.length) {
            for (var k = arr.length - 1; k >= 0; k--) {
                var t = Number(arr[k].ts) || 0;
                if (t) { lastTs = t; break; }
            }
        }
        if (!lastTs && role.lastChatTime) lastTs = Number(role.lastChatTime) || 0;

        function relStr(ts) {
            if (!ts) return '这是你们第一次聊天';
            var diff = now.getTime() - ts;
            if (diff < 60000) return '刚刚';
            if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
            var d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            var d1o = new Date(ts);
            var d1 = new Date(d1o.getFullYear(), d1o.getMonth(), d1o.getDate()).getTime();
            var dayDiff = Math.round((d0 - d1) / 86400000);
            var hm = pad(d1o.getHours()) + ':' + pad(d1o.getMinutes());
            if (dayDiff <= 0) {
                var h = Math.floor(diff / 3600000);
                return h >= 1 ? h + '小时前' : '刚刚';
            }
            if (dayDiff === 1) return '昨天 ' + hm;
            if (dayDiff === 2) return '前天 ' + hm;
            if (dayDiff < 30) return dayDiff + '天前（' + weekdays[d1o.getDay()] + ' ' + hm + '）';
            return '很久以前（' + (d1o.getMonth() + 1) + '月' + d1o.getDate() + '日）';
        }

        return '【当前时间】\n' +
            '现在是 ' + absStr + '。\n' +
            '距上一条消息：' + relStr(lastTs) + '。\n' +
            '时间使用规则：\n' +
            '1. 你对“现在是几点、是白天还是晚上、该吃饭还是该睡觉、要不要道早安/晚安”的判断，必须严格以上面的时间和时段为准，不要凭感觉。\n' +
            '2. 时段不符的话不要说：白天/下午/傍晚不要催对方去睡觉、不要说晚安；深夜/凌晨不要说早安、不要当成白天；没到饭点不要默认人家正在吃饭。\n' +
            '3. 提到“多久没聊、你怎么才回、好久不见”时，按上面给出的相对时间，不要自己估算或编造时间。';
    },

    // 场景层：每个场景自己的规则
    // scene: 'chat' | 'phone' | 'traces_dialogue' | 'traces_article' | 'letter' | 'custom'
    // extra: { silence: bool, customRules: string, ... }
    buildScenePrompt: function(scene, role, extra) {
        extra = extra || {};
        var base = app.buildBaseContext(role, { xpMode: extra.xpMode === true });
        var sceneRules = '';

        switch (scene) {
            case 'chat':
                sceneRules = app._sceneRules_chat();
                break;
            case 'phone':
                sceneRules = app._sceneRules_phone(extra);
                break;
            case 'traces_dialogue':
                sceneRules = app._sceneRules_tracesDialogue();
                break;
            case 'traces_article':
                sceneRules = app._sceneRules_tracesArticle();
                break;
            case 'letter':
                sceneRules = app._sceneRules_letter();
                break;
            case 'custom':
                sceneRules = extra.customRules || '';
                break;
            default:
                sceneRules = app._sceneRules_chat();
        }

        // 拼接顺序：越稳定越靠前（利于 API 缓存命中），每次都会变的放最后
        var result = base + '\n\n' + sceneRules;
        if (scene === 'chat' || scene === 'phone') {
            var stickerSummary = app.getStickerSummary();
            if (stickerSummary) result = result + '\n\n' + stickerSummary;
            var musicSummary = app.getMusicStatusSummary(role, extra.userMessage);
            if (musicSummary) result = result + '\n\n' + musicSummary;
            // 瞬息卡片已按真实时间合并进聊天历史；这里不再重复注入同一份摘要。
        }
        if (extra.tempRules) result = result + '\n\n' + extra.tempRules;
        // 连续对话要求：放在 system 靠近结尾的位置（首尾效应最强），强制模型承接上文
        if (scene === 'chat' || scene === 'phone' || scene === 'traces_dialogue') {
            result = result + '\n\n' +
                '【连续对话要求】\n' +
                '这是你和对方正在进行的连续对话，不是第一次见面，也不是各说各的。\n' +
                '回复前先接住对方上一条、以及最近几条的内容：对方提过的事情、情绪、约定和问题都要顺着接；不要重复已经说过的话，不要凭空换话题、跳情绪。\n' +
                '当"通用规则或格式"和"你们实际聊过的内容"冲突时，以你们真实发生过的对话为准。';
        }
        var timeContext = app.buildTimeContext(role);
        if (timeContext) result = result + '\n\n' + timeContext;
        return result.trim();
    },

    // 场景：普通文字聊天
    _sceneRules_chatSlim: function() {
        return '【Pocket Chat 聊天规则】\n' +
            '只输出手机聊天内容，不写动作、心理或旁白；语气词括号可保留。语气、称呼和标点遵循专属说话风格，不硬加语气词。\n' +
            '普通文字直接写；分多条发送时用句号「。」分隔。文字与卡片可在同次回复中分行发送，但不可混写；语音单独发送。\n' +
            '仅真正发送时才使用以下独立行，提到红包或地点不等于发送：\n' +
            '[红包]金额 备注（数字金额，备注最多10字）\n' +
            '[位置]地点名 备注（地点最多5字）\n' +
            '聊天自然发展到想见面时，才在回复末尾单独写：[邀约]不超过10字的文案；正文不要重复邀约。';
    },
    _sceneRules_chat: function() {
        return '【Pocket Chat 聊天规则】\n' +
            '1. 只输出对方手机上能看到的消息内容。\n' +
            '2. 禁止输出任何不属于手机聊天的信息。不要写（看向窗外）（低声说）等动作旁白，不要写【动作】【心理活动】等标记。括号内如果只是语气词如（呜呜）（别这样）则可以保留。\n' +
            '3. 情绪按你的说话风格自然表达，不要为了表达情绪而硬加语气词。\n' +
            '4. 消息类型完全独立，一次只能做一件事：要么发文字，要么发一个红包，要么发一个地点，要么发语音。绝不能混在一起，绝不能把红包或地点的内容当作普通文字发出来。\n' +
            '5. 【发红包格式】当你要发红包时，单独用一行写：\n' +
            '[红包]金额 备注\n' +
            '例如：[红包]88 一点心意\n' +
            '金额写数字，备注写在金额后面用空格隔开，可留空，备注最多10个中文字符。只有真的在发红包（给对方钱、发吉利数字）时才写这一行；只是在聊天里提到“红包”这两个字时不要写。\n\n' +
            '【发位置格式】当你要发位置时，单独用一行写：\n' +
            '[位置]地点名 备注\n' +
            '例如：[位置]海边 上次你说想来这里\n' +
            '地点名写在[位置]后面，最多5个中文字符；备注用空格隔开，可留空。只有真的在分享一个具体地点时才写这一行。\n\n' +
            '【文本和卡片禁止混用】\n' +
            '- 普通文字直接写，不要加任何标记。\n' +
            '- 红包和位置是独立卡片，绝不能把 [红包] 或 [位置] 的内容混进普通文字里。\n' +
            '- 如果一句话里既有文字又有红包/位置，必须拆开：文字单独一行，[红包]或[位置]单独一行，用换行分隔。\n' +
            '- 一次回复里可以既有文字又有卡片，但每一段必须独立、清晰。\n' +
            '6. 红包和位置本身就是消息，会以独立卡片形式显示，不会变成文字气泡。\n' +
            '7. 严格遵守你的人设语气和说话习惯。\n\n' +
            '【消息形式】\n' +
            '1. 想分多条消息发送时，用句号「。」分隔每条消息，系统会拆成多条发送。\n' +
            '2. 这是手机聊天，不是写文章。你的语气、称呼、标点、句尾是否用语气词，一律以你的专属说话风格为准，不要套用任何统一的说话腔调。\n\n' +
            '【线下邀约】\n' +
            '当聊天自然走到"想见面"这一步时，你可以在回复的**最末尾**单独写一行：\n' +
            '[邀约]一句短文案\n' +
            '文案不超过 10 个字，比如"他约你下楼""想见你"。\n' +
            '系统会自动弹卡片让用户选同意或拒绝，你不需要在正文里再说邀约的事。\n' +
            '只在真的想见面、或聊天自然发展到这一步时用，不要滥用。';
    },

    // 场景：打电话
    _sceneRules_phone: function(extra) {
        var rules = '【通话规则】\n' +
            '1. 这是实时电话通话，不是打字聊天，也不是写文章。\n' +
            '2. 口语化，像真人打电话一样自然，可以有停顿、语气词、重复，不要书面语。\n' +
            '3. 一次说1-3句话，不要长篇大论。打电话是一来一回的，说完就等对方回应。\n' +
            '4. 禁止动作旁白、禁止括号描写、禁止【动作】【心理活动】等标记。\n' +
            '5. 不要用句号「。」分隔多条消息，打电话是连续说的一段话。\n' +
            '6. 严格遵守你的人设语气和说话习惯。\n\n' +
            '【沉默处理规则】\n' +
            '1. 如果对方一段时间没有说话，你不需要确认"在吗""还在听吗""你说话啊"这类话。\n' +
            '2. 自然地延续当前话题，或者主动开启一个你感兴趣的新话题，就像真实通话中冷场时自己找话说一样。\n' +
            '3. 可以分享你刚才想到的事、问一个轻松的问题、或者自言自语式地说点什么，保持你的人设和语气，不要生硬。';
        if (extra && extra.silence) {
            rules += '\n\n【当前状态】对方现在没有说话，请你自然地继续说下去，不要等对方回应。';
            if (app._featOn('pk_feat_phone_silence_progress', true)) {
                rules += '\n【主动接话：避免复读】\n' +
                    '1. 先看你刚才已经说过的内容，不得原句复述，也不得只换几个词重复同一个问题、安慰或邀请。\n' +
                    '2. 必须让话题向前走：补充一个新细节、说出自己的一个新想法，或提出一个与刚才内容有关但更容易回答的具体问题。\n' +
                    '3. 如果上一轮已经提问而对方没有回答，这次不要继续追问；改用一两句陈述自然收尾，或换到一个轻松的新话题。\n' +
                    '4. 不得编造对方已经回应、做了动作或答应了你；没有新内容时宁可只说简短一句，不要凑话。';
                if (Number(extra.silenceCount) >= 2) {
                    if (app._featOn('pk_feat_phone_continuous_silence', true)) {
                        rules += '\n这是你连续第 ' + Number(extra.silenceCount) + ' 次主动接话。对方仍未回应，你要继续往下说，但不得重复前面任何一轮的问题或意思；可以补充新信息，也可以自然换到一个轻松的新话题。每轮只说有新内容的一两句话。';
                    } else {
                        rules += '\n这是你连续第二次主动接话。不要重复上一轮的话题和问题，优先说一句完整、轻松的新内容，然后自然停下来。';
                    }
                }
            }
        }
        return rules;
    },

    // 场景：瞬息-面对面对话
    _sceneRules_tracesDialogue: function() {
        return '【面对面对话规则】\n' +
            '1. 这是一次面对面的对话，不是手机聊天。\n' +
            '2. 你可以用括号描写动作、神态、心理活动，例如（看向窗外）（低声说）。\n' +
            '3. 请用中文回复，对话自然。\n' +
            '4. 不要输出任何标签或格式标记。\n' +
            '5. 严格遵守你的人设语气和说话习惯。';
    },

    // 场景：瞬息-文章/故事
    _sceneRules_tracesArticle: function() {
        return '【写作规则】\n' +
            '1. 请根据用户的引导诉求，写一段完整的故事或文章（300-800字）。\n' +
            '2. 用中文，风格优美自然。\n' +
            '3. 直接输出文章内容，不要加任何解释或标签。\n' +
            '4. 严格遵守你的人设和世界观。';
    },

    // 场景：信件
    _sceneRules_letter: function() {
        return '【书信规则】\n' +
            '1. 这是一封手写信件，用书信的格式和语气。\n' +
            '2. 开头有称呼，结尾有署名和日期感。\n' +
            '3. 语气真诚自然，像真人写的信，不要太正式。\n' +
            '4. 严格遵守你的人设语气和说话习惯。';
    },

    // 将中转 API 的 HTTP / 返回体错误转成可诊断、但不泄露密钥的提示。
    _textAPIErrorReply: function(status, body, networkError) {
        var detail = '';
        try {
            var parsed = typeof body === 'string' ? JSON.parse(body) : body;
            if (parsed && parsed.error) {
                detail = typeof parsed.error === 'string' ? parsed.error : (parsed.error.message || parsed.error.code || '');
            } else if (parsed && parsed.message) detail = parsed.message;
        } catch (e) {
            detail = String(body || '').replace(/\s+/g, ' ').trim().slice(0, 180);
        }
        var raw = (status ? 'HTTP ' + status + ' ' : '') + (detail || networkError || '接口没有返回有效内容');
        var friendly = app.translateAPIError ? app.translateAPIError(raw) : (networkError || '接口暂时无法正常回复');
        return '【AI请求失败】' + (status ? 'HTTP ' + status + '：' : '') + friendly;
    },

    // 统一文本模型传输层：所有 OpenAI 兼容文本请求共用地址、鉴权和 fetch 入口。
    // 各功能仍自行负责提示词、消息结构、温度、结果解析和失败提示。
    requestTextAPI: function(cfg, requestOptions) {
        cfg = cfg || app.config || {};
        requestOptions = requestOptions || {};
        var headers = Object.assign({}, requestOptions.headers || {}, {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + (cfg.key || '')
        });
        var url = String(cfg.url || '').replace(/\/+$/, '') + '/chat/completions';
        return fetch(url, Object.assign({}, requestOptions, { headers: headers }));
    },

    // 矢量图标（stroke 风格，统一线性图标）
    _svgIcon: function(name) {
        var p = {
            star: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
            'star-fill': '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
            edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
            regen: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>',
            trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
            pen: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>'
        };
        return p[name] || '';
    },

    // 流式输出：onChunk(textDelta) 每收到一段就回调，resolve 完整文本
    requestTextAPIStream: function(cfg, requestOptions, onChunk) {
        cfg = cfg || app.config || {};
        var headers = Object.assign({}, requestOptions.headers || {}, {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + (cfg.key || '')
        });
        var url = String(cfg.url || '').replace(/\/+$/, '') + '/chat/completions';
        var body = Object.assign({}, requestOptions.body ? JSON.parse(requestOptions.body) : {}, { stream: true });
        return fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body) }).then(function(res) {
            if (!res.ok) return res.text().then(function(t) { throw new Error('API error ' + res.status + ': ' + t); });
            var reader = res.body.getReader();
            var decoder = new TextDecoder('utf-8');
            var full = '';
            function read() {
                return reader.read().then(function(r) {
                    if (r.done) return full;
                    var text = decoder.decode(r.value, { stream: true });
                    var lines = text.split('\n');
                    lines.forEach(function(line) {
                        line = line.trim();
                        if (!line || line.indexOf('data: ') !== 0) return;
                        var data = line.slice(6);
                        if (data === '[DONE]') return;
                        try {
                            var j = JSON.parse(data);
                            var delta = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
                            if (delta) { full += delta; if (onChunk) onChunk(delta, full); }
                        } catch(e) {}
                    });
                    return read();
                });
            }
            return read();
        });
    },

    // 统一AI调用入口
    // opts: { scene, role, userMessage, history, extra, temperature, cleanBrackets }
    callAI: function(opts) {
        opts = opts || {};
        var scene = opts.scene || 'chat';
        var role = opts.role;
        var userMessage = opts.userMessage || '';
        var extra = opts.extra || {};
        if (userMessage) extra.userMessage = userMessage;

        var cfg = app.config;
        if (!cfg.key) return Promise.resolve('请在设置中配置 API Key ♡');

        // 构建system prompt
        var systemPrompt = app.buildScenePrompt(scene, role, extra);

        // 构建历史消息
        var msgsForAI = [];
        if (opts.history && opts.history.length > 0) {
            msgsForAI = opts.history;
        } else if (role && app.chats[role.id]) {
            var cleanedHistory = app.getCleanedHistory(role, 60, userMessage);
            // 去掉刚存进历史的重复当前用户消息（忽略引用前缀与空白后比对）
            if (userMessage && cleanedHistory.length > 0) {
                function _plainT(t) { return String(t || '').replace(/^\s*(【[^】]*】|（[^）]*）|\([^)]*\))\s*/g, '').replace(/\s+/g, ' ').trim(); }
                var _newN = _plainT(userMessage);
                for (var _j = cleanedHistory.length - 1; _j >= 0; _j--) {
                    var _lh = cleanedHistory[_j];
                    if (_lh.role !== 'user') continue;
                    var _hN = _plainT(_lh.content);
                    if (_hN === _newN || (_newN && _hN && (_hN.indexOf(_newN) === 0 || _newN.indexOf(_hN) === 0))) cleanedHistory.splice(_j, 1);
                    break;
                }
            }
            var fewShots = (scene === 'chat') ? app.getFewShotExamples(role) : [];
            msgsForAI = fewShots.concat(cleanedHistory);
        }
        if (userMessage) msgsForAI.push({ role: 'user', content: userMessage });

        var msgs = [{ role: 'system', content: systemPrompt }].concat(msgsForAI);

        var temperature = (opts.temperature !== undefined) ? opts.temperature : 0.7;
        var shouldClean = opts.cleanBrackets !== false;

        function cleanBrackets(reply) {
            if (!reply) return reply;
            reply = app._stripTtsTags(reply);
            reply = reply.replace(/[（(][^）)]{6,}[）)]/g, '');
            reply = reply.replace(/\s+/g, ' ').trim();
            return reply;
        }

        console.log('[callAI] scene:', scene, 'role:', role ? app._ceName(role) : 'null', 'msg长度:', userMessage.length);
        return app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: msgs, temperature: temperature })
        })
        .then(function(r) {
            return r.text().then(function(body) {
                if (!r.ok) return app._textAPIErrorReply(r.status, body);
                return body;
            });
        })
        .then(function(text) {
            if (String(text || '').indexOf('【AI请求失败】') === 0) return text;
            var d;
            try { d = JSON.parse(text); } catch (e) { return app._textAPIErrorReply(0, text, '接口返回的内容不是有效 JSON'); }
            if (d && d.error) return app._textAPIErrorReply(0, d, '');
            var reply = (d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
            if (!String(reply || '').trim()) return app._textAPIErrorReply(0, d, '接口返回成功，但没有有效回复文本');
            return shouldClean ? cleanBrackets(reply) : reply;
        })
        .catch(function(err) {
            return app._textAPIErrorReply(0, '', err && err.message ? err.message : '网络连接失败');
        });
    },

getSystemPromptForRole: function(role, userMessage) {
    var xpOn = role && role.id && app.xpModeActive[role.id] === true;
    return app.buildScenePrompt('chat', role, { xpMode: xpOn, userMessage: userMessage });
},

    openModal: function(mask) {
        mask = mask || document.getElementById('p-modal-mask');
        if (!mask) return;
        if (mask._closeTimer) { clearTimeout(mask._closeTimer); mask._closeTimer = null; }
        mask.classList.remove('is-closing','is-open');
        mask.style.display = 'flex';
        mask.setAttribute('role','dialog');
        mask.setAttribute('aria-modal','true');
        void mask.offsetWidth;
        requestAnimationFrame(function() {
            if (mask.style.display !== 'none') mask.classList.add('is-open');
        });
    },
    closeModal: function(mask) {
        mask = mask || document.getElementById('p-modal-mask');
        if (!mask || mask.style.display === 'none') return;
        if (mask._closeTimer) clearTimeout(mask._closeTimer);
        mask.classList.remove('is-open');
        mask.classList.add('is-closing');
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        mask._closeTimer = setTimeout(function() {
            mask.style.display = 'none';
            mask.classList.remove('is-closing');
            mask._closeTimer = null;
        }, reduced ? 0 : 180);
    },
    showModal: function(title, body, confirmText, callback) {
    var mask = document.getElementById('p-modal-mask');
    var titleEl = document.getElementById('p-modal-title');
    var bodyEl = document.getElementById('p-modal-body');
    var cancelBtn = document.getElementById('p-btn-cancel');
    var confirmBtn = document.getElementById('p-btn-confirm');
    
    titleEl.innerText = title || '提示';
    bodyEl.innerText = body || '';
    bodyEl.style.whiteSpace = 'pre-line';
    
    if (confirmText) {
        confirmBtn.style.display = 'block';
        confirmBtn.innerText = confirmText;
        if (callback) {
            confirmBtn.onclick = function() {
                app.closeModal(mask);
                callback();
            };
        } else {
            confirmBtn.onclick = function() { app.closeModal(mask); };
        }
    } else {
        confirmBtn.style.display = 'none';
    }
    // 有 callback = 确认类（取消有意义，保留）；无 callback = 纯提示（取消无意义，隐藏）
    if (callback) {
        cancelBtn.style.display = 'block';
        cancelBtn.innerText = '取消';
        cancelBtn.onclick = function() { app.closeModal(mask); };
    } else {
        cancelBtn.style.display = 'none';
    }
    app.openModal(mask);
},

    phone: {
        active: false,
        roleId: null,
        callId: null,
        direction: 'outgoing',
        startTime: 0,
        timerInterval: null,
        isSpeaking: false,
        speakQueue: [],
        currentAudio: null,
        historyView: false,
        dialTimeout: null,
        dragStartY: 0,
        dragCurrentY: 0,
        isDragging: false,
        // MediaRecorder录音相关
        mediaRecorder: null,
        audioChunks: [],
        audioContext: null,
        analyser: null,
        silenceTimer: null,
        lastSpeechTime: 0,
        recording: false,
        recognizing: false,
        speechRecognition: null,
        waitingForReply: false,
        textMode: false,
        silenceTimeout: null,
        silenceCount: 0,
        pendingIncoming: null,
        incomingTimeout: null,
        proactiveReason: '',
        floatingExpanded: false
    },

    _phoneHasBrowserSpeechRecognition: function() {
        return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    },

    _phoneCanUseASR: function() {
        var canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
        // 电话语音输入需要具备麦克风录音能力；浏览器原生识别优先且不需要 API Key。
        if (canRecord && app._phoneHasBrowserSpeechRecognition()) return true;
        // 浏览器不支持原生识别时，才允许用已配置的音频转写 API 作为备用。
        var key = localStorage.getItem('asr_key') || '';
        return !!key && canRecord;
    },

    _phoneSwitchToTextMode: function(reason) {
        if (!app.phone.active) return;
        app._phoneStopSTT();
        app.phone.textMode = true;
        // 文字输入框只在上滑头像后的通话记录层显示；主通话屏不放输入框。
        var bar = document.getElementById('phone-text-input-bar');
        if (bar) bar.style.display = app.phone.historyView ? 'block' : 'none';
        if (app.phone.historyView) app._phoneBindTextInput();
        var sub = document.getElementById('phone-realtime-sub');
        if (sub) sub.innerText = reason || '当前无法语音输入，可以直接打字';
        app._phoneSetStatus('通话中 · 文字输入');
        app._phoneSetHalo('listening');
        app._phoneStartSilenceTimer();
    },

    startPhoneCall: function() {
        console.log('[PHONE] 发起打电话');
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (!role || role.id === 1) { app.showModal('提示', '不能给小助手打电话哦', '知道啦'); return; }
        // 检查TTS语音生成配置（必须，否则角色没法说话）
        var voiceCfg = app._ceGetVoice(role);
        var voiceId = voiceCfg.voiceId || '';
        var groupId = localStorage.getItem('minimax_group_id') || '';
        var apiKey = localStorage.getItem('minimax_api_key') || '';
        console.log('[PHONE] 角色:', app._ceName(role), 'voiceId:', voiceId ? '已配置' : '空', 'MiniMax GroupId:', groupId ? '已配置' : '空');
        if (!voiceId) { app.showModal('提示', '请先在好友设置→语音设置里配置 Voice ID，否则角色没法说话', '知道啦'); return; }
        if (!groupId || !apiKey) { app.showModal('提示', '请先在设置→MiniMax语音里配置 API Key', '知道啦'); return; }

        // 检查ASR语音识别配置（只影响输入方式，不影响能不能打电话）
        var hasASR = app._phoneCanUseASR();
        console.log('[PHONE] ASR配置:', hasASR ? '已配置（语音输入）' : '未配置（文字输入）');

        app.phone.roleId = role.id;
        app.phone.direction = 'outgoing';
        app.phone.callId = 'call_' + Date.now();
        app.phone.speakQueue = [];
        app.phone.isSpeaking = false;
        app.phone.silenceCount = 0;
        app.phone.textMode = !hasASR;

        // 在拨号手势的响应链里立即创建并解锁音频会话（iOS 要求由用户手势激活）
        app._bindAudioUnlock();
        var ctx0 = app._getAudioCtx();
        if (ctx0 && ctx0.state === 'suspended') { try { ctx0.resume(); } catch(e) {} }

        // 不管有没有ASR，都跳转大头像通话页
        app._phoneSetupUI(role);
        app._phoneSetStatus('等待接听…');
        app._phoneSetHalo('listening');
        document.getElementById('phone-close-btn').style.display = 'none';
        app.navigateTo('phone-call-view');
        // 3秒后自动接通
        app.phone.dialTimeout = setTimeout(function() { app._phoneConnectCall(); }, 3000);
    },

    _phoneSendLiveTextFromInput: function() {
        var input = document.getElementById('phone-live-text-input');
        if (!input) return;
        var text = input.value.trim();
        if (!text) return;
        input.value = ''; input.style.height = 'auto';
        app._phoneSendUserText(text);
    },

    _phoneBindLiveTextInput: function() {
        var input = document.getElementById('phone-live-text-input');
        if (!input || input._bound) return;
        input._bound = true;
        input.addEventListener('keydown', function(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); app._phoneSendLiveTextFromInput(); } });
        input.addEventListener('input', function() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 76) + 'px'; });
    },

    // 文字模式输入框发送
    _phoneSendTextFromInput: function() {
        var input = document.getElementById('phone-text-input');
        if (!input) return;
        var text = input.value.trim();
        if (!text) return;
        input.value = '';
        input.style.height = 'auto';
        app._phoneSendUserText(text);
    },

    // 绑定通话文字输入框事件（回车发送、自动高度）
    _phoneBindTextInput: function() {
        var input = document.getElementById('phone-text-input');
        if (!input || input._bound) return;
        input._bound = true;
        // 回车发送（Shift+回车换行）
        input.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                app._phoneSendTextFromInput();
            }
        });
        // 自动高度
        input.addEventListener('input', function() {
            input.style.height = 'auto';
            input.style.height = Math.min(input.scrollHeight, 80) + 'px';
        });
    },

    _phoneSetupUI: function(role) {
        var name = app._ceName(role) || '角色';
        document.getElementById('phone-role-name').innerText = name;
        var avatar = app._ceAvatar(role);
        var circle = document.getElementById('phone-avatar-circle');
        circle.style.transition = 'none';
        circle.style.transform = 'translate3d(0,0,0) rotate(0deg) scale(1,1)';
        var phoneHalo0 = document.getElementById('phone-halo');
        if (phoneHalo0) { phoneHalo0.style.transition = 'none'; phoneHalo0.style.transform = ''; }
        if (avatar && avatar.startsWith('data:')) {
            circle.innerHTML = '<img src="' + esc(avatar) + '" style="width:100%;height:100%;object-fit:cover;">';
        } else if (avatar && avatar.startsWith('img_')) {
            circle.innerHTML = '<div class="phone-avatar-placeholder">' + esc(name.charAt(0)) + '</div>';
            app.imageDB.get(avatar).then(function(data) {
                if (data) circle.innerHTML = '<img src="' + esc(data) + '" style="width:100%;height:100%;object-fit:cover;">';
            });
        } else {
            circle.innerHTML = '<div class="phone-avatar-placeholder">' + esc(name.charAt(0)) + '</div>';
        }
        document.getElementById('phone-realtime-sub').innerText = '';
        document.getElementById('phone-history-overlay').classList.remove('active');
        app.phone.historyView = false;
        document.getElementById('phone-timer').innerText = '00:00';
        // 绑定拖拽手势
        app._phoneBindDrag();
    },

    _phoneBindDrag: function() {
        var circle = document.getElementById('phone-avatar-circle');
        var stage = document.getElementById('phone-avatar-stage');
        if (!circle || !stage || circle._dragBound) return;
        circle._dragBound = true;

        /*
         * 果冻头像：沿用 Claude 预览的“阻尼位移 + 弹簧回弹 + 轻点抖动”物理逻辑。
         * 普通拖动可上下左右；只有向上超过阈值才进入通话记录。
         */
        var x=0, y=0, vx=0, vy=0, dragging=false;
        var startX=0, startY=0, rawX=0, rawY=0, moved=0, running=false, last=0;

        var damp = function(d) {
            return d * .60 / (1 + Math.abs(d) / 110);
        };

        var paint = function() {
            var speed = Math.hypot(vx, vy);
            var angle = Math.atan2(vy, vx) * 180 / Math.PI;
            var stretch = Math.min(.20, speed * .0006 + Math.hypot(x, y) * .0012);
            var sx = 1 + stretch;
            var sy = 1 - stretch * .85;
            circle.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + angle + 'deg) scale(' + sx + ',' + sy + ') rotate(' + (-angle) + 'deg)';

            var halo = document.getElementById('phone-halo');
            if (halo) {
                halo.style.transform = 'translate3d(' + (x * .50) + 'px,' + (y * .50) + 'px,0) scale(' + (1 + Math.min(.16, Math.hypot(x,y) / 700)) + ')';
            }
        };

        var tick = function(t) {
            var dt = Math.min(.032, (t - last) / 1000 || .016);
            last = t;

            if (!dragging) {
                /* 弹簧：回到原位，同时保留一点惯性 */
                vx += (-170 * x - 9 * vx) * dt;
                vy += (-170 * y - 9 * vy) * dt;
                x += vx * dt;
                y += vy * dt;

                if (Math.abs(x) + Math.abs(y) + Math.abs(vx) + Math.abs(vy) < .30) {
                    x = y = vx = vy = 0;
                    paint();
                    running = false;
                    return;
                }
            }

            paint();
            requestAnimationFrame(tick);
        };

        var go = function() {
            if (!running) {
                running = true;
                last = performance.now();
                requestAnimationFrame(tick);
            }
        };

        var reset = function() {
            x = y = vx = vy = 0;
            rawY = 0;
            paint();
            circle.classList.remove('dragging');
        };

        var onDown = function(e) {
            if (!app.phone.active || app.phone.historyView) return;
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            rawX = 0;
            rawY = 0;
            moved = 0;
            circle.classList.add('dragging');
            circle.style.transition = 'none';
            if (circle.setPointerCapture) circle.setPointerCapture(e.pointerId);
            go();
            e.preventDefault();
        };

        var onMove = function(e) {
            if (!dragging) return;
            var dx = e.clientX - startX;
            var dy = e.clientY - startY;
            var nx = damp(dx);
            var ny = damp(dy);

            /* 用当前位移差产生速度，松手时才会有真正的惯性回弹 */
            vx = (nx - x) * 40;
            vy = (ny - y) * 40;
            x = nx;
            y = ny;
            rawX = dx;
            rawY = dy;
            moved = Math.max(moved, Math.hypot(dx,dy));
            paint();
            e.preventDefault();
        };

        var onUp = function() {
            if (!dragging) return;
            dragging = false;
            circle.classList.remove('dragging');

            var goHistory = rawY < -110 && Math.abs(rawX) < Math.max(72, Math.abs(rawY) * .72);
            /* 横向偏移不能太大，保持“向上滑”才是进入记录 */
            if (goHistory) {
                circle.style.transition = 'none';
                x = 0;
                y = -132;
                vx = 0;
                vy = 0;
                paint();
                var halo = document.getElementById('phone-halo');
                if (halo) halo.style.transform = 'translate3d(0,-30px,0) scale(1.06)';
                setTimeout(function() {
                    app._phoneOpenHistory();
                    /* 让记录页完全接管后，把头像物理状态归零；返回时才能自然弹回 */
                    reset();
                }, 180);
            } else {
                /* Claude 版最关键的小细节：轻点不是“没反应”，而是轻轻抖一下 */
                if (moved < 6) {
                    vx = 0;
                    vy = -380;
                }
                go();
            }
            rawX = rawY = 0;
        };

        circle.addEventListener('pointerdown', onDown);
        circle.addEventListener('pointermove', onMove);
        circle.addEventListener('pointerup', onUp);
        circle.addEventListener('pointercancel', onUp);
        circle.addEventListener('lostpointercapture', onUp);
    },

    _phoneOpenHistory: function() {
        app.phone.historyFromRecord = false;
        app.phone.historyView = true;
        var overlay = document.getElementById('phone-history-overlay');
        if (!overlay) return;
        overlay.classList.add('active');
        app._phoneRenderLiveHistory();
        var textBar = document.getElementById('phone-text-input-bar');
        if (textBar) textBar.style.display = app.phone.textMode ? 'block' : 'none';
        if (app.phone.textMode) app._phoneBindTextInput();
        var listEl = document.getElementById('phone-history-list');
        if (listEl && !app.phone.textMode) {
            var startY = 0, startTop = 0, draggingDown = false;
            listEl.ontouchstart = function(e) { startY = e.touches[0].clientY; startTop = listEl.scrollTop; draggingDown = true; };
            listEl.ontouchmove = function(e) {
                if (!draggingDown || startTop > 0) return;
                var dy = e.touches[0].clientY - startY;
                if (dy > 12) { e.preventDefault(); }
            };
            listEl.ontouchend = function(e) {
                if (!draggingDown) return;
                draggingDown = false;
                var endY = e.changedTouches[0].clientY;
                if (startTop <= 0 && endY - startY > 92) app._phoneCloseHistory();
            };
        }
    },

    _phoneCloseHistory: function() {
        app.phone.historyView = false;
        var overlay = document.getElementById('phone-history-overlay');
        if (overlay) { overlay.classList.remove('active'); overlay.ontouchstart = null; overlay.ontouchmove = null; overlay.ontouchend = null; }
        // 从通话记录详情打开时，关闭即返回聊天，不把空的通话页留在下面。
        if (app.phone.historyFromRecord) {
            app.phone.historyFromRecord = false;
            app.navigateTo('chat-detail-view');
            return;
        }
        if (app._phoneShowFloating) app._phoneShowFloating();
    },

    // 统一构建一条通话消息：文字就是消息正文，播放只控制音频，不再展开重复文字
    _phoneMsgHtml: function(m) {
        var isUser = m.sender === 'user';
        var text = (m.content && m.content.text) || '';
        var cleanText = text.replace(/\([^)]*\)/g, '').replace(/<#[0-9.]+#>/g, '').trim();
        if (!cleanText) return '';
        var audioId = !isUser ? m.content._phoneAudioId : null;
        var html = '<div class="phone-msg-row ' + (isUser ? 'user' : 'ai') + '"><div class="phone-msg-bubble">';
        html += '<span class="phone-msg-text">' + cleanText.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span>';
        if (audioId) {
            var est = Math.max(1, Math.ceil(cleanText.length / 8));
            html += '<div class="phone-msg-audio">';
            html += '<button id="hpbtn_' + audioId + '" class="phone-msg-play-btn" onclick="app._toggleHistoryAudio(\'' + escJs(audioId) + '\')" aria-label="播放">' + app._PLAY_SVG + '</button>';
            html += '<span class="phone-msg-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';
            html += '<span class="phone-msg-time" id="hptime_' + audioId + '">' + app._phoneFormatDuration(est) + '</span>';
            html += '</div>';
        }
        html += '</div></div>';
        return html;
    },

    _phoneRenderLiveHistory: function() {
        var roleId = app.phone.roleId;
        var callId = app.phone.callId;
        var allMs = app.chats[roleId] || [];
        var callMsgs = allMs.filter(function(m) { return m.content && m.content.callId === callId; });
        var listEl = document.getElementById('phone-history-list');
        var html = '';
        callMsgs.forEach(function(m) { html += app._phoneMsgHtml(m); });
        if (!html) html = '<div class="phone-history-empty">还没有通话内容</div>';
        listEl.innerHTML = html;
        listEl.scrollTop = listEl.scrollHeight;
        var meta = document.getElementById('phone-history-meta');
        if (meta) meta.innerText = (app.phone.active ? '通话中 · ' : '本次通话 · ') + (document.getElementById('phone-timer') ? document.getElementById('phone-timer').innerText : '00:00');
    },

    _histPlayer: { audioId: null, buffer: null, source: null, startedAt: 0, offset: 0, playing: false, raf: null },
    _PLAY_SVG: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5.5v13l10-6.5-10-6.5Z"/></svg>',
    _PAUSE_SVG: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5.5v13M16 5.5v13"/></svg>',

    _toggleHistoryAudio: function(audioId) {
        var hp = app._histPlayer;
        if (hp.playing && hp.audioId === audioId) { app._pauseHistoryAudio(); return; }  // 暂停
        if (hp.audioId === audioId && hp.buffer) {
            app._startHistorySource(hp.buffer, hp.offset);  // 断点续播
            return;
        }
        app._stopHistoryAudio();
        hp.audioId = audioId; hp.offset = 0;
        var ctx = app._getAudioCtx();
        if (!ctx) { app.showModal('播放失败', '当前环境不支持音频播放', '知道啦'); return; }
        // iOS Safari 必须尽量在用户点击的同步调用栈里解锁 AudioContext，不能等 IndexedDB/解码后才 resume。
        var unlockPromise = (ctx.state === 'suspended' && ctx.resume) ? ctx.resume().catch(function(e){ console.warn('[通话记录] 音频解锁失败', e); }) : Promise.resolve();
        app.audioDB.get(audioId).then(function(raw) {
            if (!raw || hp.audioId !== audioId) { app.showModal('播放失败', '音频不存在', '知道啦'); return; }
            var bytes = app._audioRawToBytes(raw);
            if (!bytes || !bytes.length) { app.showModal('播放失败', '音频数据损坏', '知道啦'); return; }
            var exactBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            ctx.decodeAudioData(exactBuffer, function(buf) {
                if (hp.audioId !== audioId) return;
                hp.buffer = buf;
                var tEl = document.getElementById('hptime_' + audioId);
                if (tEl) tEl.innerText = app._phoneFormatDuration(Math.round(buf.duration));
                unlockPromise.then(function() {
                    if (hp.audioId !== audioId) return;
                    if (ctx.state === 'suspended') { app.showModal('播放失败', 'iPhone 尚未允许网页播放声音，请再点一次播放按钮', '知道啦'); return; }
                    app._startHistorySource(buf, 0);
                }).catch(function(){ app.showModal('播放失败', 'iPhone 尚未允许网页播放声音，请再点一次播放按钮', '知道啦'); });
            }, function() { app.showModal('播放失败', '无法解码此音频', '知道啦'); });
        }).catch(function(e) { app.showModal('播放失败', '读取音频失败', '知道啦'); });
    },

    _startHistorySource: function(buffer, offset) {
        var ctx = app._getAudioCtx();
        var hp = app._histPlayer;
        var source = ctx.createBufferSource();
        var gain = ctx.createGain(); gain.gain.value = 1;
        source.buffer = buffer;
        source.connect(gain); gain.connect(ctx.destination);
        hp.source = source;
        hp.startedAt = ctx.currentTime - offset;
        hp.playing = true;
        source.onended = function() { if (hp.source === source && hp.playing) app._historyAudioEnded(); };
        try { source.start(0, offset); } catch(e) { return; }
        var btn = document.getElementById('hpbtn_' + hp.audioId);
        if (btn) { btn.innerHTML = app._PAUSE_SVG; btn.setAttribute('aria-label', '暂停'); }
        var wave = document.querySelector('#phone-history-list [data-audio-id="' + hp.audioId + '"] .phone-msg-wave');
        if (!wave) { var audioBtn = document.getElementById('hpbtn_' + hp.audioId); if (audioBtn && audioBtn.parentNode) wave = audioBtn.parentNode.querySelector('.phone-msg-wave'); }
        if (wave && buffer && buffer.getChannelData) {
            var sampleData = buffer.getChannelData(0), bars = wave.querySelectorAll('i'), block = Math.max(1, Math.floor(sampleData.length / Math.max(1, bars.length)));
            for (var wi = 0; wi < bars.length; wi++) { var peak = 0; for (var sj = wi * block; sj < Math.min(sampleData.length, (wi + 1) * block); sj += 8) peak = Math.max(peak, Math.abs(sampleData[sj] || 0)); bars[wi].style.height = Math.max(3, Math.round(3 + peak * 17)) + 'px'; }
            wave.classList.add('audio-derived');
        }
        cancelAnimationFrame(hp.raf);
        var tick = function() {
            if (!hp.playing) return;
            var cur = ctx.currentTime - hp.startedAt;
            if (cur >= buffer.duration) { app._historyAudioEnded(); return; }
            var tEl = document.getElementById('hptime_' + hp.audioId);
            if (tEl) tEl.innerText = app._phoneFormatDuration(Math.ceil(buffer.duration - cur));
            hp.raf = requestAnimationFrame(tick);
        };
        hp.raf = requestAnimationFrame(tick);
    },

    _pauseHistoryAudio: function() {
        var hp = app._histPlayer;
        if (!hp.playing) return;
        var ctx = app._getAudioCtx();
        hp.offset = ctx.currentTime - hp.startedAt;
        hp.playing = false;
        cancelAnimationFrame(hp.raf);
        if (hp.source) { try { hp.source.onended = null; hp.source.stop(); } catch(e) {} hp.source = null; }
        var btn = document.getElementById('hpbtn_' + hp.audioId);
        if (btn) { btn.innerHTML = app._PLAY_SVG; btn.setAttribute('aria-label', '播放'); }
        if (hp.buffer) {
            var tEl = document.getElementById('hptime_' + hp.audioId);
            if (tEl) tEl.innerText = app._phoneFormatDuration(Math.ceil(hp.buffer.duration - hp.offset));
        }
    },

    _historyAudioEnded: function() {
        var hp = app._histPlayer;
        hp.playing = false; hp.offset = 0;
        cancelAnimationFrame(hp.raf);
        hp.source = null;
        var btn = document.getElementById('hpbtn_' + hp.audioId);
        if (btn) { btn.innerHTML = app._PLAY_SVG; btn.setAttribute('aria-label', '播放'); }
        if (hp.buffer) {
            var tEl = document.getElementById('hptime_' + hp.audioId);
            if (tEl) tEl.innerText = app._phoneFormatDuration(Math.round(hp.buffer.duration));
        }
    },

    _stopHistoryAudio: function() {
        var hp = app._histPlayer;
        hp.playing = false;
        cancelAnimationFrame(hp.raf);
        if (hp.source) { try { hp.source.onended = null; hp.source.stop(); } catch(e) {} hp.source = null; }
        if (hp.audioId) {
            var btn = document.getElementById('hpbtn_' + hp.audioId);
            if (btn) btn.innerHTML = app._PLAY_SVG;
        }
        hp.audioId = null; hp.buffer = null; hp.offset = 0;
    },

    _phoneMinimizeCall: function() {
        if (!app.phone.active) return;
        app.phone.floatingExpanded = false;
        var mini = document.getElementById('phone-floating-mini');
        if (mini) mini.style.display = 'none';
        app.activeRoleId = app.phone.roleId || app.activeRoleId;
        app.navigateTo('chat-detail-view');
        app._phoneShowFloating();
    },

    _phoneShowFloating: function() {
        var root = document.getElementById('phone-floating-root');
        if (!root) return;
        app._phoneBindFloatingDrag();
        var historyOverlay = document.getElementById('phone-history-overlay');
        var show = !!(app.phone.active && app.currentView !== 'phone-call' && !(historyOverlay && historyOverlay.classList.contains('active')));
        root.style.display = show ? 'flex' : 'none';
        var role = app.roles.find(function(r) { return r.id === app.phone.roleId; });
        var name = role ? (app._ceName(role) || '角色') : '通话中';
        var avatar = role ? app._ceAvatar(role) : '';
        ['phone-floating-avatar','phone-floating-mini-avatar'].forEach(function(id) {
            var el = document.getElementById(id); if (!el) return;
            var sourceKey = avatar || '';
            if (el._phoneAvatarSource === sourceKey) return;
            el._phoneAvatarSource = sourceKey;
            if (avatar && (avatar.startsWith('data:') || avatar.startsWith('http'))) {
                el.innerHTML = '<img src="' + esc(avatar) + '" alt="">';
            } else if (avatar && avatar.startsWith('img_')) {
                var requestedId = avatar;
                if (!el.querySelector('img')) el.textContent = name.charAt(0);
                app.imageDB.get(avatar).then(function(data) {
                    var current = document.getElementById(id);
                    if (data && current && current._phoneAvatarSource === requestedId) current.innerHTML = '<img src="' + esc(data) + '" alt="">';
                }).catch(function(){});
            } else {
                el.textContent = name.charAt(0);
            }
        });
        var nameEl = document.getElementById('phone-floating-mini-name'); if (nameEl) nameEl.textContent = name;
        var sub = document.getElementById('phone-floating-mini-sub');
        if (sub) sub.textContent = '通话中 · ' + (document.getElementById('phone-timer') ? document.getElementById('phone-timer').innerText : '00:00');
        var textRow = document.getElementById('phone-floating-text-row'); if (textRow) textRow.style.display = app.phone.textMode ? 'flex' : 'none';
        var mini = document.getElementById('phone-floating-mini'); if (mini && !app.phone.floatingExpanded) mini.style.display = 'none';
    },

    _phoneBindFloatingDrag: function() {
        var bubble = document.getElementById('phone-floating-bubble');
        var root = document.getElementById('phone-floating-root');
        if (!bubble || !root || bubble._dragBound) return;
        bubble._dragBound = true;
        var sx = 0, sy = 0, startRight = 14, startBottom = 94, moved = false;
        bubble.addEventListener('touchstart', function(e) {
            if (!e.touches || !e.touches[0]) return;
            sx = e.touches[0].clientX; sy = e.touches[0].clientY;
            startRight = Math.max(0, window.innerWidth - root.getBoundingClientRect().right);
            startBottom = Math.max(0, window.innerHeight - root.getBoundingClientRect().bottom);
            moved = false;
        }, {passive:true});
        bubble.addEventListener('touchmove', function(e) {
            if (!e.touches || !e.touches[0]) return;
            var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
            if (Math.abs(dx) + Math.abs(dy) < 8 && !moved) return;
            moved = true;
            e.preventDefault();
            root.style.right = Math.max(4, Math.min(window.innerWidth - 60, startRight - dx)) + 'px';
            root.style.bottom = Math.max(70, Math.min(window.innerHeight - 60, startBottom - dy)) + 'px';
        }, {passive:false});
        bubble.addEventListener('touchend', function() {
            if (moved) { app._phoneFloatingDragged = true; setTimeout(function(){ app._phoneFloatingDragged = false; }, 300); }
        }, {passive:true});
    },

    _phoneToggleFloating: function() {
        app.phone.floatingExpanded = !app.phone.floatingExpanded;
        var mini = document.getElementById('phone-floating-mini');
        if (mini) mini.style.display = app.phone.floatingExpanded ? 'block' : 'none';
        if (app.phone.floatingExpanded) app._phoneShowFloating();
    },

    _phoneSendFloatingText: function() {
        var input = document.getElementById('phone-floating-text');
        if (!input || !app.phone.active) return;
        var text = input.value.trim(); if (!text) return;
        input.value = ''; input.style.height = 'auto';
        app._phoneSendUserText(text);
    },

    _phoneBindFloatingText: function() {
        var input = document.getElementById('phone-floating-text');
        if (!input || input._bound) return;
        input._bound = true;
        input.addEventListener('keydown', function(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); app._phoneSendFloatingText(); } });
        input.addEventListener('input', function() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 72) + 'px'; });
    },

    _phoneConnectCall: function() {
        console.log('[PHONE] 电话接通, textMode:', app.phone.textMode);
        app.phone.active = true;
        app.phone.startTime = Date.now();
        var minimizeBtn = document.getElementById('phone-close-btn');
        if (minimizeBtn) {
            minimizeBtn.style.display = 'flex';
            minimizeBtn.onclick = app._phoneMinimizeCall;
            minimizeBtn.setAttribute('aria-label', '收起通话');
        }
        app.phone.floatingExpanded = false;
        app._phoneStartTimer();
        app._phoneBindFloatingText();
        app._phoneShowFloating();
        app._phoneSetStatus('正在接通…');
        app._phoneSetHalo('thinking');
        // 只请求开场白，不启动麦克风/沉默计时器
        // 开场白播放完后 _phoneNextSpeak 队列空时会自动进入收听（STT+沉默计时器）
        var role = app.roles.find(function(r) { return r.id === app.phone.roleId; });
        if (role) {
            var proactiveReason = app.phone.proactiveReason || '';
            var openingMessage = proactiveReason ? '（你主动打电话给用户，原因是：' + proactiveReason + '。电话刚接通，请自然地先开口。）' : '（电话接通了，你先开口说话）';
            var openingRules = proactiveReason ? '这是你主动打来的电话。结合来电原因“' + proactiveReason + '”和你的人设，自然地先开口；不要解释系统规则，不要机械复述原因，也不要太长。' : '这是电话刚接通的第一句话，自然地打招呼或开口说话，不要太长。';
            app.callAI({
                scene: 'phone',
                role: role,
                userMessage: openingMessage,
                extra: { tempRules: openingRules },
                cleanBrackets: true
            }).then(function(reply) {
                app._phoneHandleAIReply(reply);
            }).catch(function() {
                // 开场白失败也进入收听状态
                if (app.phone.textMode) {
                    app._phoneStartSilenceTimer();
                } else {
                    app._phoneStartSTT();
                    app._phoneStartSilenceTimer();
                }
            });
        }
    },

    endPhoneCall: function() {
        console.log('[PHONE] 挂断电话');
        clearTimeout(app.phone.dialTimeout);
        app._phoneClearSilenceTimer();
        app._phoneStopSTT();
        app._phoneStopTimer();
        app.phone.speakQueue = [];
        app.stopVoice();
        app._stopHistoryAudio();
        app.phone.isSpeaking = false;
        app.phone.waitingForReply = false;
        var duration = app.phone.active ? Math.round((Date.now() - app.phone.startTime) / 1000) : 0;
        // 即使在接通前主动挂断，也保留一枚可回看的通话胶囊；通话时长可以为 0。
        if (app.phone.callId) {
            app._phoneSaveCallRecord(duration);
        }
        app.phone.active = false;
        app.phone.floatingExpanded = false;
        var floatingRoot = document.getElementById('phone-floating-root'); if (floatingRoot) floatingRoot.style.display = 'none';
        app.phone.callId = null;
        app.phone.textMode = false;
        app.phone.silenceCount = 0;
        app.phone.proactiveReason = '';
        app.renderChatMessages();
        app.navigateTo('chat-detail-view');
    },

    _phoneSaveCallRecord: function(duration) {
        var roleId = app.phone.roleId;
        if (!roleId) return;
        var record = {
            id: app.phone.callId,
            roleId: roleId,
            startTime: app.phone.startTime,
            endTime: Date.now(),
            duration: duration,
            direction: app.phone.direction,
            status: 'completed'
        };
        var existingRecord = (app.callRecords || []).find(function(r) { return r.id === record.id; });
        if (existingRecord) { Object.assign(existingRecord, record); }
        else app.callRecords.push(record);
        if (!app.chats[roleId]) app.chats[roleId] = [];
        var existingMessage = app.chats[roleId].find(function(m) { return m.msgType === 'call_record' && m.content && m.content.callId === record.id; });
        if (existingMessage) { existingMessage.content.duration = duration; existingMessage.content.direction = app.phone.direction; existingMessage.ts = record.endTime; }
        else app.chats[roleId].push({ sender: 'system', msgType: 'call_record', content: { callId: record.id, duration: duration, direction: app.phone.direction }, ts: Date.now() });
        var role = app.roles.find(function(r) { return r.id === roleId; });
        if (role) { role.lastMsg = '通话 ' + app._phoneFormatDuration(duration); role.lastTime = app.getClockStr(); }
        app.saveAll();
        app.renderChatMessages();
        app.renderPocketChatList();
    },

    _phoneStartTimer: function() {
        app._phoneStopTimer();
        app.phone.timerInterval = setInterval(function() {
            var s = Math.floor((Date.now() - app.phone.startTime) / 1000);
            var el = document.getElementById('phone-timer');
            if (el) el.innerText = app._phoneFormatDuration(s);
            var floatingSub = document.getElementById('phone-floating-mini-sub');
            if (floatingSub && app.phone.active) floatingSub.innerText = '通话中 · ' + app._phoneFormatDuration(s);
        }, 1000);
    },

    _phoneStopTimer: function() {
        if (app.phone.timerInterval) { clearInterval(app.phone.timerInterval); app.phone.timerInterval = null; }
    },

    _phoneFormatDuration: function(sec) {
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
    },

    _phoneSetStatus: function(text) {
        var el = document.getElementById('phone-call-status');
        if (el) el.innerText = text;
    },

    _phoneSetHalo: function(state) {
        var halo = document.getElementById('phone-halo');
        if (!halo) return;
        halo.className = 'phone-halo ' + state;
    },

    _phoneStartSTT: function() {
        if (!app.phone.active || app.phone.isSpeaking || app.phone.waitingForReply || app.phone.textMode || app.phone.recognizing || app.phone.recording) return;
        var subEl = document.getElementById('phone-realtime-sub');
        var SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;

        // 第一优先：浏览器原生语音转文字，不上传录音，也不需要 ASR API Key。
        if (SpeechRecognitionAPI) {
            try {
                var recognition = new SpeechRecognitionAPI();
                recognition.lang = 'zh-CN';
                recognition.continuous = false;
                recognition.interimResults = true;
                recognition.maxAlternatives = 1;
                var finalText = '';
                app.phone.speechRecognition = recognition;
                app.phone.recognizing = true;
                if (subEl) subEl.innerText = '正在听你说话…';
                recognition.onresult = function(event) {
                    var interim = '';
                    for (var i = event.resultIndex; i < event.results.length; i++) {
                        var piece = (event.results[i][0] && event.results[i][0].transcript || '').trim();
                        if (event.results[i].isFinal) finalText += piece;
                        else interim += piece;
                    }
                    if (subEl && interim) subEl.innerText = '听到：' + interim;
                    if (finalText.trim()) {
                        var text = finalText.trim();
                        finalText = '';
                        app.phone.recognizing = false;
                        try { recognition.stop(); } catch(e) {}
                        if (app.phone.speechRecognition === recognition) app.phone.speechRecognition = null;
                        app._phoneSendUserText(text);
                    }
                };
                recognition.onerror = function(event) {
                    console.warn('[PHONE] 浏览器语音识别失败:', event.error);
                    app.phone.recognizing = false;
                    if (app.phone.speechRecognition === recognition) app.phone.speechRecognition = null;
                    if (!app.phone.active || app.phone.isSpeaking) return;
                    // 浏览器不支持/拒绝麦克风时，优先降级为文字输入；网络偶发错误则尝试 API。
                    if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture' || event.error === 'not-supported') {
                        app._phoneSwitchToTextMode('浏览器无法使用语音输入，请直接打字');
                    } else if ((localStorage.getItem('asr_key') || '') && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
                        app._phoneStartASRRecorder();
                    } else {
                        app._phoneSwitchToTextMode('语音识别暂不可用，请直接打字');
                    }
                };
                recognition.onend = function() {
                    if (app.phone.speechRecognition === recognition) app.phone.speechRecognition = null;
                    app.phone.recognizing = false;
                    if (!app.phone.active || app.phone.isSpeaking || app.phone.textMode || finalText.trim()) return;
                    setTimeout(function() {
                        if (app.phone.active && !app.phone.isSpeaking && !app.phone.waitingForReply && !app.phone.textMode && !app.phone.recognizing) app._phoneStartSTT();
                    }, 500);
                };
                recognition.start();
                return;
            } catch(err) {
                console.warn('[PHONE] 启动浏览器语音识别失败:', err);
                app.phone.recognizing = false;
                app.phone.speechRecognition = null;
                if (!(localStorage.getItem('asr_key') || '') || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) {
                    app._phoneSwitchToTextMode('浏览器无法使用语音输入，请直接打字');
                    return;
                }
            }
        }

        // 第二优先：仅在浏览器没有原生识别时，才使用已配置的 ASR API。
        if ((localStorage.getItem('asr_key') || '') && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
            app._phoneStartASRRecorder();
            return;
        }
        app._phoneSwitchToTextMode('当前浏览器不支持语音输入，请直接打字');
    },

    // OpenAI 兼容转写的录音备用路径；不作为默认路径。
    _phoneStartASRRecorder: function() {
        console.log('[PHONE] 启动 API 备用录音识别...');
        var subEl = document.getElementById('phone-realtime-sub');
        if (app.phone.recording || !app.phone.active || app.phone.isSpeaking) return;
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream) {
            if (!app.phone.active || app.phone.isSpeaking || app.phone.textMode) {
                stream.getTracks().forEach(function(t) { t.stop(); });
                return;
            }
            if (subEl) subEl.innerText = '正在听你说话…';
            var audioCtx = null;
            try {
                var AC = window.AudioContext || window.webkitAudioContext;
                if (AC) {
                    audioCtx = new AC();
                    var source = audioCtx.createMediaStreamSource(stream);
                    var analyser = audioCtx.createAnalyser();
                    analyser.fftSize = 256;
                    source.connect(analyser);
                    app.phone.audioContext = audioCtx;
                    app.phone.analyser = analyser;
                }
            } catch(e) { console.warn('[PHONE] 音量检测不可用:', e); }
            app.phone.mediaStream = stream;
            var mr;
            try { mr = new MediaRecorder(stream); }
            catch(e) {
                stream.getTracks().forEach(function(t) { t.stop(); });
                app._phoneSwitchToTextMode('浏览器无法录音，请直接打字');
                return;
            }
            app.phone.mediaRecorder = mr;
            app.phone.audioChunks = [];
            mr.ondataavailable = function(e) { if (e.data.size > 0) app.phone.audioChunks.push(e.data); };
            mr.onstop = function() {
                if (app.phone.audioChunks.length) {
                    var blob = new Blob(app.phone.audioChunks, { type: mr.mimeType || 'audio/webm' });
                    app.phone.audioChunks = [];
                    app._phoneSendASR(blob);
                }
                if (app.phone.mediaStream) {
                    app.phone.mediaStream.getTracks().forEach(function(t) { t.stop(); });
                    app.phone.mediaStream = null;
                }
                if (app.phone.audioContext) { try { app.phone.audioContext.close(); } catch(e) {} app.phone.audioContext = null; }
                app.phone.analyser = null;
                app.phone.mediaRecorder = null;
            };
            mr.start();
            app.phone.recording = true;
            app.phone.lastSpeechTime = Date.now();
            var dataArray = app.phone.analyser ? new Uint8Array(app.phone.analyser.frequencyBinCount) : null;
            function checkVolume() {
                if (!app.phone.recording || app.phone.isSpeaking) return;
                var now = Date.now();
                var avg = 0;
                if (app.phone.analyser && dataArray) {
                    app.phone.analyser.getByteFrequencyData(dataArray);
                    for (var i = 0; i < dataArray.length; i++) avg += dataArray[i];
                    avg /= dataArray.length;
                }
                if (avg > 12) {
                    app.phone.lastSpeechTime = now;
                    if (subEl) subEl.innerText = '正在听…';
                } else if (now - app.phone.lastSpeechTime > 1800 && mr.state === 'recording') {
                    app.phone.recording = false;
                    try { mr.stop(); } catch(e) {}
                    return;
                }
                requestAnimationFrame(checkVolume);
            }
            checkVolume();
        }).catch(function(err) {
            console.warn('[PHONE] API备用录音失败:', err);
            app._phoneSwitchToTextMode('麦克风不可用，请直接打字，角色仍会语音回复');
        });
    },

    _phoneSendASR: function(blob) {
        var subEl = document.getElementById('phone-realtime-sub');
        if (subEl) subEl.innerText = '识别中...';
        var asrKey = localStorage.getItem('asr_key') || '';
        var asrBaseUrl = 'https://api.openai.com/v1';
        var asrModel = localStorage.getItem('asr_model') || 'whisper-1';
        console.log('[PHONE] 发送ASR(OpenAI兼容), blob大小:', blob.size, '类型:', blob.type, 'baseUrl:', asrBaseUrl, 'model:', asrModel);
        if (!asrKey || !asrBaseUrl) {
            if (subEl) subEl.innerText = '未配置语音识别';
            app.showModal('需要配置语音识别', '请先去 设置→语音识别 里填写 OpenAI API Key', '知道啦');
            return;
        }
        var formData = new FormData();
        formData.append('file', blob, 'voice.webm');
        formData.append('model', asrModel);
        formData.append('language', 'zh');
        app.requestASRAPI(asrBaseUrl, asrKey, {
            method: 'POST',
            body: formData
        })
        .then(function(res) {
            console.log('[PHONE] ASR HTTP状态:', res.status);
            return res.text().then(function(text) {
                var json = null;
                try { json = JSON.parse(text); } catch(e) {}
                return { status: res.status, json: json, rawText: text };
            });
        })
        .then(function(result) {
            console.log('[PHONE] ASR返回:', result);
            if (result.status !== 200) {
                if (subEl) subEl.innerText = '语音识别不可用，已切换文字输入';
                app._phoneSwitchToTextMode('语音识别 API 暂不可用，请直接打字，角色仍会语音回复');
                return;
            }
            var json = result.json || {};
            var text = (json.text || '').trim();
            if (text) {
                console.log('[PHONE] 识别到文字:', text);
                if (subEl) subEl.innerText = '听到了：' + text;
                app._phoneSendUserText(text);
            } else {
                console.log('[PHONE] 未识别到文字');
                if (subEl) subEl.innerText = '没听清，请再说一次';
                if (app.phone.active && !app.phone.isSpeaking) {
                    setTimeout(function() {
                        if (app.phone.active && !app.phone.isSpeaking) { app._phoneStartSTT(); app._phoneStartSilenceTimer(); }
                    }, 500);
                }
            }
        })
        .catch(function(err) {
            console.error('[PHONE] ASR请求失败:', err);
            app._phoneSwitchToTextMode('语音识别 API 连接失败，请直接打字，角色仍会语音回复');
        });
    },


    _artDefaults: function() {
        return {
            common: '真实拍摄感，不是插画，不是3D渲染。轻微噪点，构图不必完美。不要过度磨皮，不要水印和文字。手机实拍，非精修，非广告片质感。',
            person: '人物必须与参考图一致，五官、发型、年龄感不得改变。日常光线，皮肤保留真实纹理。背景、动作、穿着按场景来，不预设氛围。',
            object: '静物实拍，自然光，浅景深，主体清晰，背景略虚，桌面或手持视角。',
            scenery: '真实景观，自然光，不过度饱和，手机广角视角，允许杂物入镜。'
        };
    },
    getArtStyle: function() {
        var d = app._artDefaults();
        var s = null;
        try { s = JSON.parse(localStorage.getItem('pk_art_style') || 'null'); } catch (e) {}
        s = s || {};
        return {
            common: s.common || d.common,
            person: s.person || d.person,
            object: s.object || d.object,
            scenery: s.scenery || d.scenery
        };
    },
    fillArtStyle: function() {
        var s = app.getArtStyle();
        var ids = { common: 'art-common', person: 'art-person', object: 'art-object', scenery: 'art-scenery' };
        Object.keys(ids).forEach(function(k) {
            var el = document.getElementById(ids[k]);
            if (el) el.value = s[k];
        });
    },
    saveArtStyle: function() {
        var s = {
            common: (document.getElementById('art-common') || {}).value || '',
            person: (document.getElementById('art-person') || {}).value || '',
            object: (document.getElementById('art-object') || {}).value || '',
            scenery: (document.getElementById('art-scenery') || {}).value || ''
        };
        localStorage.setItem('pk_art_style', JSON.stringify(s));
        app.showModal('提示', '画风已保存', '确定');
    },
    resetArtStyle: function() {
        localStorage.removeItem('pk_art_style');
        app.fillArtStyle();
        app.showModal('提示', '已恢复默认画风，记得点保存', '确定');
    },

    _isPhotoRequest: function(text) {
        if (!text) return false;
        return /自拍|拍张照|拍个照|拍一张|发张照片|发张图|近照|拍张自拍/.test(text);
    },
    _startPhotoFlow: function(role, text, input) {
        var roleId = role.id;
        if (!app.chats[roleId]) app.chats[roleId] = [];
        var now = app._ceNow ? app._ceNow() : Date.now();
        app.chats[roleId].push({ sender: 'user', msgType: 'text', content: { text: text }, ts: now });
        role.lastMsg = text;
        role.lastTime = app.getClockStr();
        role.lastChatTime = now;
        if (input) input.value = '';
        app.renderChatMessages();
        app.saveAll();
        app.renderPocketChatList();

        var phTs = (app._ceNow ? app._ceNow() : Date.now()) + 1;
        app.chats[roleId].push({ sender: 'ai', msgType: 'text', content: { text: '正在拍照…' }, ts: phTs });
        app.renderChatMessages();

        app._buildPhotoBrief(role, text).then(function(brief) {
            return app._requestPhoto(brief).then(function(src) {
                return { brief: brief, src: src };
            });
        }).then(function(r) {
            var imageId = 'photo_' + Date.now();
            return app.imageDB.save(imageId, r.src).then(function() {
                return { imageId: imageId, brief: r.brief, src: r.src };
            });
        }).then(function(r) {
            var msgs = app.chats[roleId] || [];
            for (var i = 0; i < msgs.length; i++) {
                if (msgs[i].ts === phTs) {
                    msgs[i].content.text = r.brief.caption || '给你。';
                    break;
                }
            }
            var desc = '想拍：' + (r.brief.scene || '');
            msgs.push({ sender: 'ai', msgType: 'image', content: { imageId: r.imageId, desc: desc, text: r.brief.caption || '' }, ts: (app._ceNow ? app._ceNow() : Date.now()) });
            role.lastMsg = '[照片]';
            role.lastTime = app.getClockStr();
            app.saveAll();
            app.renderChatMessages();
            if (app._hydrateChatImages) app._hydrateChatImages();
            app.renderPocketChatList();
            app._photoLookBack(roleId, r.imageId, r.src, desc);
        }).catch(function(err) {
            var msgs = app.chats[roleId] || [];
            for (var i = 0; i < msgs.length; i++) {
                if (msgs[i].ts === phTs) {
                    msgs[i].content.text = '今天光不好，拍糊了，回头再给你拍。';
                    break;
                }
            }
            app.saveAll();
            app.renderChatMessages();
            if (window.console) console.log('photo flow error', err);
        });
    },
    _buildPhotoBrief: function(role, userText) {
        var fallback = { type: '人', scene: userText, light: '', shot: '前置自拍，略高角度', mood: '', caption: '给你。' };
        var cfg = app.config || {};
        if (!cfg.key || !cfg.url) return Promise.resolve(fallback);
        var sys = '你是拍照指令生成器。根据对话，输出一个JSON对象，不要输出任何其他文字。字段：type（只能是"人""物""景"之一）、scene（场景，30字内，只写与主体有关的）、light（光线，20字内）、shot（镜头，15字内）、mood（情绪，10字内）、caption（角色发照片时配的一句话，20字内，口语）。';
        var user = '角色：' + (role.name || '对方') + '。用户说：' + userText + '。请生成拍照指令。';
        return fetch(cfg.url.replace(/\/+$/, '') + '/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], temperature: 0.7 })
        }).then(function(res) { return res.json(); }).then(function(data) {
            var txt = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
            if (!txt) return fallback;
            var m = txt.match(/\{[\s\S]*\}/);
            if (!m) return fallback;
            var o = JSON.parse(m[0]);
            return {
                type: o.type || '人',
                scene: o.scene || userText,
                light: o.light || '',
                shot: o.shot || '',
                mood: o.mood || '',
                caption: o.caption || '给你。'
            };
        }).catch(function() { return fallback; });
    },
    _requestPhoto: function(brief) {
        var cfg = app.getDrawCfg();
        var art = app.getArtStyle();
        var typeTpl = brief.type === '物' ? art.object : (brief.type === '景' ? art.scenery : art.person);
        var prompt = art.common + '\n' + typeTpl +
            '\n场景：' + brief.scene +
            (brief.light ? '\n光线：' + brief.light : '') +
            (brief.shot ? '\n镜头：' + brief.shot : '') +
            (brief.mood ? '\n情绪：' + brief.mood : '');
        return fetch(cfg.url.replace(/\/+$/, '') + '/images/generations', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: cfg.model, prompt: prompt, n: 1, size: cfg.size || '1024x1024' })
        }).then(function(res) {
            return res.text().then(function(t) {
                if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + t.substring(0, 200));
                var data = JSON.parse(t);
                var item = data && data.data && data.data[0];
                if (!item) throw new Error('no image');
                if (item.url) return item.url;
                if (item.b64_json) return 'data:image/png;base64,' + item.b64_json;
                throw new Error('empty image');
            });
        });
    },
    _photoLookBack: function(roleId, imageId, src, desc) {
        var v = app.getVisionCfg ? app.getVisionCfg() : null;
        if (!v || !v.key || !v.url) return;
        var body = {
            model: v.model,
            messages: [{ role: 'user', content: [
                { type: 'text', text: '用一句中文描述这张照片里实际拍到了什么，40字以内，只说画面内容。' },
                { type: 'image_url', image_url: { url: src } }
            ] }]
        };
        fetch(v.url.replace(/\/+$/, '') + '/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + v.key },
            body: JSON.stringify(body)
        }).then(function(res) { return res.json(); }).then(function(data) {
            var txt = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
            if (!txt) return;
            var msgs = app.chats[roleId] || [];
            for (var i = msgs.length - 1; i >= 0; i--) {
                if (msgs[i].msgType === 'image' && msgs[i].content && msgs[i].content.imageId === imageId) {
                    msgs[i].content.desc = desc + '；画面：' + txt.trim();
                    break;
                }
            }
            app.saveAll();
        }).catch(function() {});
    },

    // draw config (OpenAI compatible relay)
    getDrawCfg: function() {
        return JSON.parse(localStorage.getItem('pk_draw_cfg') || 'null') ||
            { key: '', url: 'https://breadog.cn/v1', model: 'gpt-image-1', size: '1024x1024' };
    },
    fillDrawForm: function() {
        var c = app.getDrawCfg();
        var k = document.getElementById('draw-key'), u = document.getElementById('draw-base-url');
        var m = document.getElementById('draw-model'), s = document.getElementById('draw-size');
        if (k) k.value = c.key || '';
        if (u) u.value = c.url || 'https://breadog.cn/v1';
        if (m) m.value = c.model || 'gpt-image-1';
        if (s) s.value = c.size || '1024x1024';
    },
    saveDrawConfig: function() {
        var key = (document.getElementById('draw-key') || {}).value || '';
        var url = (document.getElementById('draw-base-url') || {}).value || '';
        var model = (document.getElementById('draw-model') || {}).value || '';
        var size = (document.getElementById('draw-size') || {}).value || '1024x1024';
        url = url.trim().replace(/\/+$/, '');
        localStorage.setItem('pk_draw_cfg', JSON.stringify({
            key: key.trim(), url: url || 'https://breadog.cn/v1',
            model: model.trim() || 'gpt-image-1', size: size
        }));
        app.showModal('提示', '生图设置已保存', '确定');
    },
    testDrawConfig: function() {
        var c = app.getDrawCfg();
        var key = (document.getElementById('draw-key') || {}).value || c.key;
        var url = ((document.getElementById('draw-base-url') || {}).value || c.url).trim().replace(/\/+$/, '');
        key = key.trim();
        if (!key) { app.showModal('提示', '请先填写 API Key', '确定'); return; }
        app.showModal('测试中', '正在连接中转站...', '确定');
        fetch(url + '/models', { headers: { 'Authorization': 'Bearer ' + key } })
            .then(function(res) {
                if (res.status === 401 || res.status === 403) {
                    app.showModal('测试失败', 'API Key 无效或无权限（HTTP ' + res.status + '）', '确定');
                    return;
                }
                return res.text().then(function(t) {
                    if (res.ok) {
                        app.showModal('接口可达', '中转站已响应，API Key 有效。\n' + t.substring(0, 120), '确定');
                    } else {
                        app.showModal('测试结果', 'HTTP ' + res.status + '\n' + t.substring(0, 240), '确定');
                    }
                });
            })
            .catch(function(err) {
                app.showModal('测试失败', '网络或跳域错误：' + err.message, '确定');
            });
    },
    generateImageTest: function() {
        var c = app.getDrawCfg();
        var key = (document.getElementById('draw-key') || {}).value || c.key;
        var url = ((document.getElementById('draw-base-url') || {}).value || c.url).trim().replace(/\/+$/, '');
        var model = ((document.getElementById('draw-model') || {}).value || c.model).trim();
        var size = (document.getElementById('draw-size') || {}).value || c.size;
        var prompt = ((document.getElementById('draw-prompt') || {}).value || '').trim();
        var out = document.getElementById('draw-result');
        key = key.trim();
        if (!key) { app.showModal('提示', '请先填写 API Key', '确定'); return; }
        if (!prompt) { app.showModal('提示', '先写一句描述', '确定'); return; }
        if (out) out.innerHTML = '生成中，通常需要 10-40 秒...';
        fetch(url + '/images/generations', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: model, prompt: prompt, n: 1, size: size })
        }).then(function(res) {
            return res.text().then(function(t) {
                var data = null;
                try { data = JSON.parse(t); } catch (e) {}
                if (!res.ok) {
                    if (out) out.innerHTML = '失败：HTTP ' + res.status + '<br>' + t.substring(0, 300).replace(/</g, '&lt;');
                    return;
                }
                var item = data && data.data && data.data[0];
                var src = null;
                if (item) {
                    if (item.url) src = item.url;
                    else if (item.b64_json) src = 'data:image/png;base64,' + item.b64_json;
                }
                if (!src) {
                    if (out) out.innerHTML = '返回里没有图片：<br>' + t.substring(0, 300).replace(/</g, '&lt;');
                    return;
                }
                if (out) {
                    out.innerHTML = '<img src="' + src + '" style="width:100%;border-radius:12px;display:block;" alt="generated">' +
                        '<div style="margin-top:8px;font-size:12px;color:var(--text-sub);">长按图片可保存到相册</div>';
                }
            });
        }).catch(function(err) {
            if (out) out.innerHTML = '网络或跳域错误：' + err.message.replace(/</g, '&lt;');
        });
    },

    saveAsrConfig: function() {
        var key = document.getElementById('asr-key').value.trim();
        var baseUrl = 'https://api.openai.com/v1';
        var model = document.getElementById('asr-model').value.trim() || 'whisper-1';
        localStorage.setItem('asr_key', key);
        localStorage.setItem('asr_base_url', baseUrl);
        localStorage.setItem('asr_model', model);
        app.showModal('提示', '语音识别设置已保存', '确定');
    },

    testAsrConfig: function() {
        var key = document.getElementById('asr-key').value.trim();
        var baseUrl = 'https://api.openai.com/v1';
        if (!key || !baseUrl) {
            app.showModal('提示', '请先输入 API Key 和 Base URL', '确定');
            return;
        }
        app.showModal('测试中', '正在连接...', '确定');
        app.requestASRAPI(baseUrl, key, { method: 'POST' }).then(function(res) {
            return res.text().then(function(text) {
                if (res.status === 401) {
                    app.showModal('测试失败', 'API Key 无效或无权限', '确定');
                } else if (res.status === 400 || res.status === 422) {
                    app.showModal('接口可达', '语音识别接口已响应，但测试请求没有上传音频文件，因此无法确认 API Key 是否有效。请实际进行一次电话语音测试。', '确定');
                } else if (res.ok) {
                    app.showModal('接口响应正常', '接口返回 HTTP ' + res.status + '。由于未上传音频文件，仍需实际通话确认识别功能。', '确定');
                } else {
                    app.showModal('测试结果', 'HTTP ' + res.status + '\n' + text.substring(0, 240), '确定');
                }
            });
        }).catch(function(err) {
            app.showModal('测试失败', '网络错误：' + err.message, '确定');
        });
    },

    refreshSettingsStatus: function() {
        var vs = document.getElementById('settings-vision-status');
        if (vs) {
            var v = app.getVisionCfg();
            if (v.key) { vs.innerText = '已配置'; vs.classList.remove('settings-status-none'); }
            else { vs.innerText = '未配置'; vs.classList.add('settings-status-none'); }
        }
    },
    getVisionCfg: function() {
        return JSON.parse(localStorage.getItem('pk_vision_cfg') || 'null') ||
            { key: '', url: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash' };
    },
    loadVisionConfig: function() {
        var cfg = app.getVisionCfg();
        var k = document.getElementById('vision-key');
        var u = document.getElementById('vision-base-url');
        var m = document.getElementById('vision-model');
        if (k) k.value = cfg.key || '';
        if (u) u.value = cfg.url || 'https://open.bigmodel.cn/api/paas/v4';
        if (m) m.value = cfg.model || 'glm-4v-flash';
    },
    saveVisionConfig: function() {
        var cfg = {
            key: document.getElementById('vision-key').value.trim(),
            url: (document.getElementById('vision-base-url').value.trim() || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, ''),
            model: document.getElementById('vision-model').value.trim() || 'glm-4v-flash'
        };
        localStorage.setItem('pk_vision_cfg', JSON.stringify(cfg));
        app.refreshSettingsStatus();
        app.showModal('提示', '识图设置已保存', '确定');
    },
    testVisionConfig: function() {
        var cfg = {
            key: document.getElementById('vision-key').value.trim(),
            url: (document.getElementById('vision-base-url').value.trim()).replace(/\/+$/, ''),
            model: document.getElementById('vision-model').value.trim()
        };
        if (!cfg.key) { app.showModal('提示', '请先输入 API Key', '确定'); return; }
        app.showModal('测试中', '正在连接...', '确定');
        app.visionUnderstand(null, '用一个字回复：好', cfg).then(function(txt) {
            app.showModal('测试成功', '视觉接口正常：' + txt, '确定');
        }).catch(function(err) {
            app.showModal('测试失败', err.message || '连接失败', '确定');
        });
    },
    // 识图前先压缩：长边最多 1024px，转 JPEG，避免手机原图太大被中转站拒绝/超时
    _shrinkImageForVision: function(dataUrl) {
        return new Promise(function(resolve) {
            try {
                var img = new Image();
                img.onload = function() {
                    try {
                        var max = 1024, w = img.naturalWidth, h = img.naturalHeight;
                        if (!w || !h) { resolve(dataUrl); return; }
                        var k = Math.min(1, max / Math.max(w, h));
                        var cw = Math.round(w * k), ch = Math.round(h * k);
                        var c = document.createElement('canvas'); c.width = cw; c.height = ch;
                        var ctx = c.getContext('2d');
                        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
                        ctx.drawImage(img, 0, 0, cw, ch);
                        resolve(c.toDataURL('image/jpeg', 0.82));
                    } catch (e) { resolve(dataUrl); }
                };
                img.onerror = function() { resolve(dataUrl); };
                img.src = dataUrl;
            } catch (e) { resolve(dataUrl); }
        });
    },
    // 核心：让视觉模型看懂一张图，返回文字描述。dataUrl 可为空（只测连通）
    visionUnderstand: function(dataUrl, prompt, cfg) {
        cfg = cfg || app.getVisionCfg();
        if (!cfg.key) return Promise.reject(new Error('还没配置识图 API Key'));
        var shrinkP = dataUrl ? app._shrinkImageForVision(dataUrl) : Promise.resolve(null);
        return shrinkP.then(function(smallUrl) {
        var content = [{ type: 'text', text: prompt || '描述这张图' }];
        if (smallUrl) content.push({ type: 'image_url', image_url: { url: smallUrl } });
        return fetch(cfg.url + '/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'user', content: content }] })
        }); }).then(function(res) {
            return res.json().then(function(d) {
                if (!res.ok) throw new Error((d && d.error && d.error.message) || ('HTTP ' + res.status));
                var t = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
                return (t || '').trim();
            });
        });
    },

    _phoneStopSTT: function() {
        app.phone.recording = false;
        app.phone.recognizing = false;
        if (app.phone.speechRecognition) {
            try { app.phone.speechRecognition.onresult = null; app.phone.speechRecognition.onerror = null; app.phone.speechRecognition.onend = null; app.phone.speechRecognition.stop(); } catch(e) {}
            app.phone.speechRecognition = null;
        }
        if (app.phone.silenceTimer) { clearTimeout(app.phone.silenceTimer); app.phone.silenceTimer = null; }
        if (app.phone.mediaRecorder) {
            try { app.phone.mediaRecorder.onstop = null; if (app.phone.mediaRecorder.state !== 'inactive') app.phone.mediaRecorder.stop(); } catch(e) {}
            app.phone.mediaRecorder = null;
        }
        if (app.phone.mediaStream) {
            app.phone.mediaStream.getTracks().forEach(function(t) { t.stop(); });
            app.phone.mediaStream = null;
        }
        if (app.phone.audioContext) { try { app.phone.audioContext.close(); } catch(e) {} app.phone.audioContext = null; }
        app.phone.analyser = null;
    },

    _phoneSendUserText: function(text) {
        if (!text || !text.trim()) return;
        app._phoneClearSilenceTimer();
        app.phone.silenceCount = 0;  // 用户说话了，重置沉默计数
        app.phone.waitingForReply = true;
        app._playUISound('send');
        var subEl = document.getElementById('phone-realtime-sub');
        if (subEl) subEl.innerText = '正在思考';
        var roleId = app.phone.roleId;
        if (!app.chats[roleId]) app.chats[roleId] = [];
        app.chats[roleId].push({ sender: 'user', msgType: 'text', content: { text: text, callId: app.phone.callId }, ts: Date.now() });
        app.saveAll();
        // 若通话记录覆盖层正打开，立即上屏用户消息
        if (app.phone.historyView) app._phoneRenderLiveHistory();
        app._phoneSetHalo('thinking');
        app._phoneSetStatus('思考中…');
        setTimeout(function(){ app._playUISound('think'); }, 150);
        console.log('[PHONE] 发送给AI:', text);
        var role = app.roles.find(function(r) { return r.id === roleId; });
        app.callAI({ scene: 'phone', role: role, userMessage: text, cleanBrackets: true }).then(function(reply) {
            console.log('[PHONE] AI回复:', reply);
            if (subEl) subEl.innerText = '收到回复，准备说话';
            app._phoneHandleAIReply(reply);
        }).catch(function(err) {
            console.error('[PHONE] AI请求失败:', err);
            if (subEl) subEl.innerText = 'AI请求失败，请检查网络/API';
            app.phone.waitingForReply = false;
            app._phoneSetStatus('网络错误');
            app._phoneSetHalo('listening');
            app._phoneStartSilenceTimer();
        });
    },

    _phoneHandleAIReply: function(reply) {
        if (!app.phone.active) return;
        if (!reply || !String(reply).trim()) {
            app._phoneNextSpeak();
            return;
        }
        var roleId = app.phone.roleId;
        var role = app.roles.find(function(r) { return r.id === roleId; });
        // 打电话模式：不按句号拆分，整段作为一条语音播放
        var cleanText = reply.replace(/[（(][^）)]{6,}[）)]/g, '').replace(/\s+/g, ' ').trim();
        if (!cleanText) { console.log('[PHONE] AI回复为空'); app._phoneNextSpeak(); return; }
        app.chats[roleId].push({ sender: 'ai', msgType: 'text', content: { text: cleanText, callId: app.phone.callId }, ts: Date.now() });
        app.phone.speakQueue.push(cleanText);
        app.saveAll();
        if (app.phone.historyView) app._phoneRenderLiveHistory();  // 覆盖层打开时即时显示角色回复
        if (role) { role.lastMsg = cleanText.substring(0, 30); role.lastTime = app.getClockStr(); }
        app.renderPocketChatList();
        console.log('[PHONE] 待播放语音队列:', app.phone.speakQueue.length, '条');
        app._phoneNextSpeak();
    },

    // 沉默计时器：用户长时间不说话时，角色自说自话
    _phoneStartSilenceTimer: function() {
        app._phoneClearSilenceTimer();
        if (!app.phone.active) return;
        // 如果是文字模式（没配ASR），沉默时间长一些
        var delay = app.phone.textMode ? 15000 : 8000;
        app.phone.silenceTimeout = setTimeout(function() {
            if (!app.phone.active || app.phone.isSpeaking) return;
            if (!app._featOn('pk_feat_phone_continuous_silence', true) && app.phone.silenceCount >= 2) {
                console.log('[PHONE] 已连续自说自话2次，停止');
                return;
            }
            app.phone.silenceCount++;
            app._phoneSilenceSpeak();
        }, delay);
    },

    _phoneClearSilenceTimer: function() {
        if (app.phone.silenceTimeout) {
            clearTimeout(app.phone.silenceTimeout);
            app.phone.silenceTimeout = null;
        }
    },

    // 沉默时角色自说自话
    _phoneSilenceSpeak: function() {
        if (!app.phone.active) return;
        console.log('[PHONE] 沉默超时，角色自说自话');
        var subEl = document.getElementById('phone-realtime-sub');
        if (subEl) subEl.innerText = '...';
        app._phoneSetHalo('thinking');
        app._phoneSetStatus('思考中…');
        var roleId = app.phone.roleId;
        var role = app.roles.find(function(r) { return r.id === roleId; });
        app.callAI({
            scene: 'phone',
            role: role,
            userMessage: '',
            extra: { silence: true, silenceCount: app.phone.silenceCount },
            cleanBrackets: true
        }).then(function(reply) {
            console.log('[PHONE] 自说自话回复:', reply);
            app._phoneHandleAIReply(reply);
        }).catch(function() {
            app._phoneSetHalo('listening');
            app._phoneSetStatus('通话中');
            // 持续接话模式下，请求失败就安静等待，避免失败请求无限循环。
            if (!app._featOn('pk_feat_phone_continuous_silence', true)) app._phoneStartSilenceTimer();
        });
    },

    _phoneNextSpeak: function() {
        if (!app.phone.active) return;
        if (app.phone.speakQueue.length === 0) {
            app.phone.waitingForReply = false;
            app.phone.isSpeaking = false;
            app._phoneSetHalo('listening');
            app._phoneSetStatus('通话中');
            app._playUISound('listen');
            // 文字模式不启动STT，启动沉默计时器
            if (app.phone.textMode) {
                app._phoneStartSilenceTimer();
            } else {
                app._phoneStartSTT();
                app._phoneStartSilenceTimer();
            }
            return;
        }
        var text = app.phone.speakQueue.shift();
        app.phone.isSpeaking = true;
        app._phoneSetHalo('speaking');
        app._phoneSetStatus('正在说话…');
        app._phoneStopSTT();
        app._phoneClearSilenceTimer();
        app._phoneTTSAndPlay(text);
    },

    // 统一获取MiniMax TTS请求地址
    _minimaxTTSUrl: function() {
        var baseUrl = (localStorage.getItem('minimax_base_url') || 'https://api.minimax.chat').replace(/\/+$/, '');
        var gid = localStorage.getItem('minimax_group_id') || '';
        return baseUrl + '/v1/t2a_v2?GroupId=' + gid;
    },

    // 语音识别统一传输层：电话识别与配置检测共用地址和鉴权。
    // baseUrl 可填写域名或已带 /v1 的地址，避免重复拼接版本路径。
    requestASRAPI: function(baseUrl, apiKey, requestOptions) {
        requestOptions = requestOptions || {};
        var root = String(baseUrl || '').replace(/\/+$/, '');
        if (!/\/v1$/i.test(root)) root += '/v1';
        var headers = Object.assign({}, requestOptions.headers || {}, {
            'Authorization': 'Bearer ' + (apiKey || '')
        });
        return fetch(root + '/audio/transcriptions', Object.assign({}, requestOptions, { headers: headers }));
    },

    // MiniMax 语音统一传输层：试听、聊天语音、电话语音、配置测试共用地址与鉴权。
    // 各功能仍保留自己的文本、音色参数和音频处理方式。
    requestMiniMaxTTS: function(requestOptions, config) {
        requestOptions = requestOptions || {};
        config = config || {};
        var apiKey = config.apiKey || localStorage.getItem('minimax_api_key') || '';
        var url = config.baseUrl
            ? String(config.baseUrl).replace(/\/+$/, '') + '/v1/t2a_v2?GroupId=' + encodeURIComponent(config.groupId || '')
            : app._minimaxTTSUrl();
        var headers = Object.assign({}, requestOptions.headers || {}, {
            'Authorization': 'Bearer ' + apiKey,
            'Content-Type': 'application/json'
        });
        return fetch(url, Object.assign({}, requestOptions, { headers: headers }));
    },

    _audioCtx: null,
    _activeVoice: null,
    _audioUnlockBound: false,

    _getAudioCtx: function() {
        if (app._audioCtx) return app._audioCtx;
        try {
            var AC = window.AudioContext || window.webkitAudioContext;
            app._audioCtx = new AC();
        } catch(e) { app._audioCtx = null; }
        return app._audioCtx;
    },

    // 在全局用户手势中解锁音频会话（只绑定一次）。iOS 要求音频必须由用户手势激活
    _bindAudioUnlock: function() {
        if (app._audioUnlockBound) return;
        app._audioUnlockBound = true;
        var unlock = function() {
            var ctx = app._getAudioCtx();
            if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch(e) {} }
        };
        document.addEventListener('pointerdown', unlock);
        document.addEventListener('touchstart', unlock);
        document.addEventListener('click', unlock);
    },

    // base64 语音 → decodeAudioData 解码 → 经 AudioContext 播放；播放结束 resolve，失败 reject
    // 把音频原始字符串（MiniMax 默认 hex / base64 / dataURI）统一解码为 Uint8Array
    _audioRawToBytes: function(raw) {
        if (!raw) return null;
        var s = String(raw).trim();
        var explicitBase64 = /^data:[^,]*;base64,/i.test(s);
        if (s.indexOf('data:') === 0) { s = s.split(',')[1] || ''; }
        // MiniMax t2a_v2 常返回纯 hex；显式 base64 data URI 则不能误判为 hex。
        if (!explicitBase64 && /^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0) {
            var hexOut = new Uint8Array(s.length / 2);
            for (var h = 0; h < s.length; h += 2) hexOut[h / 2] = parseInt(s.substr(h, 2), 16);
            return hexOut;
        }
        // 否则按 base64
        try {
            var binary = atob(s);
            var b64Out = new Uint8Array(binary.length);
            for (var b = 0; b < binary.length; b++) b64Out[b] = binary.charCodeAt(b);
            return b64Out;
        } catch(e) { return null; }
    },

    // 任意音频原始字符串 → 标准 base64（用于统一存储）
    _audioRawToBase64: function(raw) {
        var bytes = app._audioRawToBytes(raw);
        if (!bytes) return '';
        var bin = '';
        var chunk = 0x8000;
        for (var i = 0; i < bytes.length; i += chunk) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(bin);
    },

    playVoice: function(rawAudio) {
        app._bindAudioUnlock();
        var ctx = app._getAudioCtx();
        return new Promise(function(resolve, reject) {
            if (!ctx) { reject(new Error('当前环境不支持音频播放')); return; }
            var bytes = app._audioRawToBytes(rawAudio);
            if (!bytes || !bytes.length) { reject(new Error('音频数据解析失败')); return; }
            var arrayBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            var beginDecode = function() {
                ctx.decodeAudioData(arrayBuf, function(audioBuffer) {
                    try {
                        app.stopVoice();
                        var source = ctx.createBufferSource();
                        var gain = ctx.createGain(); gain.gain.value = 1.0;
                        source.buffer = audioBuffer; source.connect(gain); gain.connect(ctx.destination);
                        app._activeVoice = source;
                        if (app.phone && app.phone.active && app.phone.isSpeaking) {
                            try { var analyser = ctx.createAnalyser(); analyser.fftSize = 128; analyser.smoothingTimeConstant = .78; source.connect(analyser); app._phoneWaveAnalyser = analyser; app._phoneWaveData = new Uint8Array(analyser.frequencyBinCount); app._phoneWaveFrame = 0; app._phoneDrawSpeakingWave(); } catch(waveErr) { console.warn('[PHONE] 环形声波初始化失败', waveErr); }
                        }
                        var finished = false;
                        source.onended = function() { if (finished) return; finished = true; if (app._activeVoice === source) app._activeVoice = null; resolve(); };
                        source.start(0);
                    } catch(e) { reject(e); }
                }, function() { reject(new Error('音频解码失败，当前环境无法播放此格式')); });
            };
            if (ctx.state === 'suspended' && ctx.resume) {
                ctx.resume().then(beginDecode).catch(function() { reject(new Error('iPhone 音频尚未解锁，请先在通话界面点击一次，再重新播放')); });
            } else beginDecode();
        });
    },

    _phoneDrawSpeakingWave: function() {
        var canvas = document.getElementById('phone-speaking-wave');
        var analyser = app._phoneWaveAnalyser;
        if (!canvas || !analyser || !app.phone || !app.phone.active || !app.phone.isSpeaking || !app._activeVoice) return;
        var ctx = canvas.getContext('2d');
        if (!ctx) return;
        var w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
        var data = app._phoneWaveData || new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        ctx.clearRect(0, 0, w, h);
        var bars = 96, inner = 164, maxLen = 25;
        ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#48b49f';
        ctx.lineWidth = 2.1; ctx.lineCap = 'round';
        for (var i = 0; i < bars; i++) {
            var angle = (Math.PI * 2 * i / bars) - Math.PI / 2;
            var value = data[Math.floor(i * data.length / bars)] / 255;
            var len = 3 + value * maxLen;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
            ctx.lineTo(cx + Math.cos(angle) * (inner + len), cy + Math.sin(angle) * (inner + len));
            ctx.globalAlpha = .42 + value * .58;
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        app._phoneWaveFrame = requestAnimationFrame(function(){ app._phoneDrawSpeakingWave(); });
    },

    _phoneStopSpeakingWave: function() {
        if (app._phoneWaveFrame) cancelAnimationFrame(app._phoneWaveFrame);
        app._phoneWaveFrame = 0; app._phoneWaveAnalyser = null; app._phoneWaveData = null;
        var canvas = document.getElementById('phone-speaking-wave');
        if (canvas) { var c = canvas.getContext('2d'); if (c) c.clearRect(0,0,canvas.width,canvas.height); }
    },

    stopVoice: function() {
        if (typeof app._phoneStopSpeakingWave === 'function') app._phoneStopSpeakingWave();
        if (app._activeVoice) {
            try { app._activeVoice.onended = null; app._activeVoice.stop(); } catch(e) {}
            app._activeVoice = null;
        }
    },

    // UI音效（与语音共用同一个 AudioContext）
    _playUISound: function(type) {
        var ctx = app._getAudioCtx();
        if (!ctx) return;
        if (ctx.state === 'suspended') { try { ctx.resume(); } catch(e) {} }
        var now = ctx.currentTime;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        var presets = {
            send:    { f0: 700,  f1: 1100, dur: 0.10, vol: 0.12, type: 'sine' },
            think:   { f0: 350,  f1: 300,  dur: 0.09, vol: 0.09, type: 'sine' },
            listen:  { f0: 900,  f1: 900,  dur: 0.07, vol: 0.08, type: 'sine' },
            receive: { f0: 500,  f1: 420,  dur: 0.08, vol: 0.10, type: 'sine' }
        };
        var p = presets[type] || presets.listen;
        osc.type = p.type;
        osc.frequency.setValueAtTime(p.f0, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, p.f1), now + p.dur);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(p.vol, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
        osc.start(now);
        osc.stop(now + p.dur + 0.02);
    },

    _phoneTTSAndPlay: function(text) {
        var roleId = app.phone.roleId;
        var role = app.roles.find(function(r) { return r.id === roleId; });
        if (!role) { app._phoneNextSpeak(); return; }
        var subEl = document.getElementById('phone-realtime-sub');
        var voiceConfig = app._ceGetVoice(role);
        var voiceId = voiceConfig.voiceId || '';
        var groupId = localStorage.getItem('minimax_group_id') || '';
        var apiKey = localStorage.getItem('minimax_api_key') || '';
        var baseUrlCfg = (localStorage.getItem('minimax_base_url') || 'https://api.minimax.chat').replace(/\/+$/, '');
        console.log('[PHONE] 请求TTS, baseUrl:', baseUrlCfg, 'voiceId:', voiceId, 'text:', text.substring(0, 30));
        if (subEl) subEl.innerText = '正在准备语音…';
        if (!voiceId || !groupId || !apiKey) {
            var missing = (!voiceId ? '• 角色Voice ID（好友设置→语音设置）\n' : '') + (!groupId ? '• Group ID（设置→MiniMax语音）\n' : '') + (!apiKey ? '• API Key（设置→MiniMax语音）\n' : '');
            app.showModal('语音配置缺失', '角色说不出话，缺少：\n' + missing + '\n注意：语音生成和聊天大模型是两套配置', '知道啦');
            app._phoneNextSpeak();
            return;
        }
        app.requestMiniMaxTTS({
            method: 'POST',
            body: JSON.stringify({
                model: localStorage.getItem('minimax_model') || 'speech-02-turbo',
                text: text,
                voice_setting: { voice_id: voiceId, speed: 1.0, vol: 1.0, pitch: 0 },
                audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000 }
            })
        }, { baseUrl: baseUrlCfg, groupId: groupId, apiKey: apiKey })
        .then(function(res) {
            console.log('[PHONE] TTS HTTP状态:', res.status);
            return res.text().then(function(raw) {
                var json = null;
                try { json = JSON.parse(raw); } catch(e) {}
                return { status: res.status, json: json, raw: raw };
            });
        })
        .then(function(result) {
            if (result.status !== 200) {
                var detail = result.json ? (result.json.message || result.json.msg || JSON.stringify(result.json).substring(0,200)) : result.raw.substring(0, 200);
                console.error('[PHONE] TTS HTTP错误:', result.status, detail);
                app.showModal('语音合成失败', 'HTTP ' + result.status + '\n\n' + detail + '\n\n请检查：\n1. API地址和API Key是否匹配（国内版/国际版）\n2. Group ID是否正确', '知道啦');
                app._phoneNextSpeak();
                return;
            }
            var json = result.json || {};
            if (json.base_resp && json.base_resp.status_code !== 0) {
                console.error('[PHONE] TTS业务错误:', json.base_resp);
                app.showModal('语音合成失败', '错误码 ' + json.base_resp.status_code + '\n' + (json.base_resp.status_msg || '未知错误') + '\n\n常见原因：Voice ID与模型不匹配、余额不足、Group ID错误', '知道啦');
                app._phoneNextSpeak();
                return;
            }
            var rawAudio = json.data && json.data.audio;
            if (!rawAudio) {
                app.showModal('语音合成异常', '服务器返回成功但没有音频数据\n返回内容：' + result.raw.substring(0, 200), '知道啦');
                app._phoneNextSpeak();
                return;
            }
            // MiniMax 默认返回 hex，统一规范化为标准 base64 再存储/播放
            var base64 = app._audioRawToBase64(rawAudio);
            console.log('[PHONE] TTS成功, 音频长度:', base64.length);
            if (subEl) subEl.innerText = '正在说话…';
            app._playUISound('receive');
            var audioId = 'audio_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
            var msgs = app.chats[roleId] || [];
            for (var i = msgs.length - 1; i >= 0; i--) {
                if (msgs[i].sender === 'ai' && msgs[i].msgType === 'text' && msgs[i].content && msgs[i].content.callId === app.phone.callId && msgs[i].content.text === text && !msgs[i].content._phoneAudioId) {
                    msgs[i].content._phoneAudioId = audioId;
                    break;
                }
            }
            app.saveAll();
            // 如果通话记录面板正开着，及时补上刚关联的播放按钮和真实波形。
            if (app.phone.historyView) app._phoneRenderLiveHistory();
            // 先确认音频已持久化，再播放；这样实时记录和历史记录都能拿到同一份音频。
            app.audioDB.save(audioId, base64).then(function() {
                if (!app.phone.active) return;
                if (app.phone.historyView) app._phoneRenderLiveHistory();
                return app.playVoice(base64);
            }).then(function() {
                if (!app.phone.active) return;
                if (app.phone.active) { if (subEl) subEl.innerText = ''; app._phoneNextSpeak(); }
            }).catch(function(err) {
                console.error('[PHONE] 播放失败:', err.message);
                app.phone.ttsFailCount = (app.phone.ttsFailCount || 0) + 1;
                app.showModal('播放失败', err.message || '音频无法播放', '知道啦');
                if (app.phone.ttsFailCount >= 2) {
                    // 连续失败2次，停止沉默自说自话，避免反复弹窗
                    app._phoneClearSilenceTimer();
                    app._phoneSetHalo('listening');
                    app._phoneSetStatus('通话中（语音播放异常）');
                } else {
                    app._phoneNextSpeak();
                }
            });
        })
        .catch(function(e) {
            console.error('[PHONE] TTS网络错误:', e);
            app.showModal('语音网络错误', '请求MiniMax失败：' + (e.message || e) + '\n\n请检查网络和API地址是否可访问', '知道啦');
            app._phoneNextSpeak();
        });
    },

    openCallRecord: function(callId) {
        if (app._callTagLongPressed) { app._callTagLongPressed = false; return; }  // 长按删除后拦截click
        var record = (app.callRecords || []).find(function(r) { return r.id === callId; });
        if (!record) return;
        var role = app.roles.find(function(r) { return r.id === record.roleId; });
        if (!role) return;
        app.phone.historyFromRecord = true;
        app.activeRoleId = record.roleId;
        var name = app._ceName(role) || '角色';
        document.getElementById('phone-role-name').innerText = name;
        document.getElementById('phone-call-status').innerText = '通话记录';
        var circle = document.getElementById('phone-avatar-circle');
        var avatar = app._ceAvatar(role);
        if (avatar && avatar.startsWith('data:')) {
            circle.innerHTML = '<img src="' + esc(avatar) + '" style="width:100%;height:100%;object-fit:cover;">';
        } else {
            circle.innerHTML = '<div class="phone-avatar-placeholder">' + esc(name.charAt(0)) + '</div>';
        }
        document.getElementById('phone-timer').innerText = app._phoneFormatDuration(record.duration);
        app._phoneSetHalo('listening');
        // 显示关闭按钮
        document.getElementById('phone-close-btn').style.display = 'flex';
        document.getElementById('phone-close-btn').onclick = function() { app.navigateTo('chat-detail-view'); };
        // 渲染记录（复用统一气泡渲染）
        var allMs = app.chats[record.roleId] || [];
        var callMsgs = allMs.filter(function(m) { return m.content && m.content.callId === record.id; });
        var listEl = document.getElementById('phone-history-list');
        var html = '';
        callMsgs.forEach(function(m) { html += app._phoneMsgHtml(m); });
        listEl.innerHTML = html;
        // 直接显示记录覆盖层
        app.phone.historyView = true;
        var ov = document.getElementById('phone-history-overlay');
        ov.classList.add('active');
        ov.style.transition = 'none';
        requestAnimationFrame(function(){ if (ov) ov.style.transition = ''; });
        ov.ontouchstart = null;
        // 历史查看模式：删除只走长按灰色标签，详情页内不放删除按钮；也不显示输入框
        var inpBar = document.getElementById('phone-text-input-bar');
        if (inpBar) inpBar.style.display = app.phone.active && app.phone.textMode ? 'block' : 'none';
        app.navigateTo('phone-call-view');
    },

    deleteCallRecord: function(callId) {
        app.showModal('删除通话', '确定删除这通通话记录吗？', '删除', function() {
            app.callRecords = (app.callRecords || []).filter(function(r) { return r.id !== callId; });
            for (var rid in app.chats) {
                app.chats[rid] = app.chats[rid].filter(function(m) {
                    return !(m.content && m.content.callId === callId) && !(m.msgType === 'call_record' && m.content && m.content.callId === callId);
                });
            }
            app.saveAll();
            app.renderChatMessages();
            app.renderPocketChatList();
        });
    },

    // 灰色通话标签长按删除手势
    _callTagTimer: null,
    _callTagLongPressed: false,
    _callTagTouchStart: function(e, callId) {
        app._callTagLongPressed = false;
        app._callTagTimer = setTimeout(function() {
            app._callTagLongPressed = true;
            app.deleteCallRecord(callId);
        }, 600);
    },
    _callTagTouchEnd: function() {
        if (app._callTagTimer) { clearTimeout(app._callTagTimer); app._callTagTimer = null; }
    },

    showComingSoon(name) { app.showModal(name, '功能正在准备中', '知道啦'); },

    pocketSwitchTab(tabName) {
        app.pocketActiveTab = tabName;
        var tabs = document.querySelectorAll('#pocket-view .tab-item'); tabs.forEach(function(t) { t.classList.remove('active'); });
        $('pocket-tab-chats').style.display = 'none'; $('pocket-tab-moments').style.display = 'none'; $('pocket-tab-me').style.display = 'none';
        if (tabName === 'chats') { $('pocket-tab-chats').style.display = 'flex'; tabs[0].classList.add('active'); app.renderPocketChatList(); }
        else if (tabName === 'moments') { $('pocket-tab-moments').style.display = 'flex'; tabs[1].classList.add('active'); app.renderMoments(); }
        else if (tabName === 'me') { $('pocket-tab-me').style.display = 'flex'; tabs[2].classList.add('active'); app.updatePocketMeTab(); }
    },

    updatePocketMeTab() {
    var av = $('pocket-me-avatar');
    if (av) {
        if (app.user.avatar && app.user.avatar.startsWith('img_')) {
            av.innerHTML = '<span style="font-size:20px;color:#7f8c8d;">M</span>';
            var avatarId = app.user.avatar;
            app.imageDB.get(avatarId).then(function(data) {
                if (data) {
                    av.innerHTML = '<img src="' + esc(data) + '" style="width:100%;height:100%;object-fit:cover;">';
                }
            }).catch(function() {});
        } else if (app.user.avatar) {
            av.innerHTML = '<img src="' + esc(app.user.avatar) + '" style="width:100%;height:100%;object-fit:cover;">';
        } else {
            av.innerHTML = '<span style="font-size:20px;color:#7f8c8d;">M</span>';
        }
    }
    var ne = $('pocket-me-name'); if (ne) ne.innerText = app.user.homeName;
    var bio = $('pocket-me-bio'); if (bio) bio.innerText = app.user.bio || '这人很懒，什么都没写';
},

renderPocketChatList() {
    var c = $('pocket-chat-list'); if (!c) return;
    var html = '';
    var searchInput = $('pocket-chat-search');
    var keyword = searchInput ? searchInput.value.trim().toLowerCase() : '';
    var assistant = app.roles.find(function(r) { return r.id === 1; });
    var otherRoles = app.roles.filter(function(r) { return r.id !== 1 && app._ceIsTalkyFriend(r); });
    var pinnedRoles = [];
    var normalRoles = [];
    for (var i = 0; i < otherRoles.length; i++) {
        var role = otherRoles[i];
        if (app._ceGetPocketValue(role, 'pinnedChat', false)) {
            pinnedRoles.push(role);
        } else {
            normalRoles.push(role);
        }
    }
    function getLastChatTs(r) {
        var msgs = app.chats[r.id] || [];
        return msgs.length > 0 ? Number(msgs[msgs.length - 1].ts) || 0 : 0;
    }
    pinnedRoles.sort(function(a, b) { return getLastChatTs(b) - getLastChatTs(a); });
    normalRoles.sort(function(a, b) { return getLastChatTs(b) - getLastChatTs(a); });
    function matchRole(r) {
        return !keyword || (app._ceName(r) || '').toLowerCase().indexOf(keyword) !== -1;
    }
    function renderRole(r) {
        var avatarHtml = '';
        if (r.id === 1) {
            avatarHtml = '<svg class="ui-icon" aria-hidden="true"><use href="#ui-phone"></use></svg>';
        } else if (app._ceAvatar(r) && app._ceAvatar(r).startsWith('img_')) {
            avatarHtml = '<img src="" data-imgid="' + app._ceAvatar(r) + '" class="avatar-load-target" style="width:100%;height:100%;object-fit:cover;display:none;" onerror="this.style.display=\'none\'"><span class="avatar-placeholder" style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:18px;color:#888;">' + (app._ceName(r) || '?').charAt(0) + '</span>';
        } else if (app._ceAvatar(r) && app._ceAvatar(r).startsWith('data:')) {
            avatarHtml = '<img src="' + app._ceAvatar(r) + '" style="width:100%;height:100%;object-fit:cover;">';
        } else if (app._ceAvatar(r)) {
            avatarHtml = '<img src="' + app._ceAvatar(r) + '" style="width:100%;height:100%;object-fit:cover;">';
        } else {
            avatarHtml = (app._ceName(r) || '?').charAt(0);
        }
        var hasUnread = false;
        if (r.letters) {
            for (var j = 0; j < r.letters.length; j++) {
                if (!r.letters[j].read) { hasUnread = true; break; }
            }
        }
        var unreadClass = hasUnread ? ' unread' : '';
        var dotHtml = hasUnread ? '<span class="unread-micro-dot"></span>' : '';
        return '<div class="chat-item' + unreadClass + '" onclick="app.openChat(' + r.id + ')"><div class="chat-item-avatar">' + avatarHtml + dotHtml + '</div><div class="chat-item-info"><div class="chat-item-name-row"><span class="chat-item-name">' + esc(app._ceName(r)) + '</span><span class="chat-item-time">' + esc((r.lastTime || '')) + '</span></div><div class="chat-item-lastmsg">' + esc((r.lastMsg || '开始聊天吧')) + '</div></div></div>';
    }
    if (assistant && matchRole(assistant)) {
        html += '<div class="pocket-chat-section pocket-chat-assistant-section"><div class="pocket-chat-section-title">手机小助手</div><div class="pocket-chat-glass">' + renderRole(assistant) + '</div></div>';
    }
    var filteredPinned = pinnedRoles.filter(matchRole);
    if (filteredPinned.length > 0) {
        html += '<div class="pocket-chat-section"><div class="pocket-chat-section-title">置顶好友</div><div class="pocket-chat-glass">';
        for (var p = 0; p < filteredPinned.length; p++) {
            html += renderRole(filteredPinned[p]);
        }
        html += '</div></div>';
    }
    var filteredNormal = normalRoles.filter(matchRole);
    html += '<div class="pocket-chat-section"><div class="pocket-chat-section-title">普通好友</div><div class="pocket-chat-glass">';
    if (filteredNormal.length > 0) {
        for (var n = 0; n < filteredNormal.length; n++) {
            html += renderRole(filteredNormal[n]);
        }
    } else {
        html += '<div style="padding:24px;text-align:center;color:var(--text-sub);font-size:13px;">暂无好友</div>';
    }
    html += '</div></div>';
    c.innerHTML = html;
        var imgs = c.querySelectorAll('.avatar-load-target');
    imgs.forEach(function(img) {
        var imgId = img.getAttribute('data-imgid');
        if (imgId) {
            app.imageDB.get(imgId).then(function(data) {
                if (data) {
                    img.src = data;
                    img.style.display = 'block';
                    var placeholder = img.parentElement.querySelector('.avatar-placeholder');
                    if (placeholder) placeholder.style.display = 'none';
                }
            }).catch(function() {});
        }
    });

},

updateChatHeaderAvatar: function(role) {
    var el=document.getElementById('chat-header-avatar');if(!el||!role)return;var avatar=app._ceAvatar(role)||'',name=app._ceName(role)||'?';el.innerHTML='';
    if(avatar&&!avatar.startsWith('img_')){el.innerHTML='<img src="'+esc(avatar)+'" alt="">';return;}
    if(avatar&&avatar.startsWith('img_')){var img=document.createElement('img');img.style.display='none';el.appendChild(img);var ph=document.createElement('span');ph.className='chat-header-avatar-placeholder';ph.innerText=name.charAt(0)||'?';el.appendChild(ph);app.imageDB.get(avatar).then(function(data){if(data&&document.getElementById('chat-header-avatar')===el){img.src=data;img.style.display='block';ph.style.display='none';}}).catch(function(){});return;}
    el.innerHTML='<span class="chat-header-avatar-placeholder">'+esc(name.charAt(0)||'?')+'</span>';
},

openChat(roleId) {
    if (app.clearQuote) app.clearQuote();
        app.activeRoleId = roleId;
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        if (!role) return;
        app.activeRoleId = role.id;
        $('chat-detail-title').innerText = app._ceName(role);
        app.updateChatHeaderAvatar(role);
        // 打开页面不代表发生了聊天；单独记录打开时间，避免重置主动互动的闲置计时。
        role.lastChatOpenedAt = app._ceNow();
        app.saveAll();
        // 聊天列表进入聊天必须立即切页，不经过全局 80ms 导航延时。
        app._navigateToCore('chat-detail-view');
        app.renderChatMessages();
        app._updateXpModeBtn();
    },
// === 统一消息渲染：文字消息 ===
renderTextMessage: function(m, isUserGroup, role) {
    var bubbleContent = m.content ? (m.content.text || '') : (m.text || '');
    var sender = m.sender || (m.type === 'user' ? 'user' : 'ai');
    var bubbleStyle = 'padding:7px 12px;background:' + (isUserGroup ? 'var(--bubble-me)' : 'var(--bubble-char)') + ';border-radius:12px;' + (isUserGroup ? 'border-bottom-right-radius:4px;' : 'border-top-left-radius:4px;') + 'font-size:13.5px;line-height:1.45;color:var(--text-main);word-wrap:break-word;max-width:85%;border:1px solid var(--border-light);';
    return '<div class="msg-bubble" data-ts="' + m.ts + '" style="' + bubbleStyle + '">' + app.richText(bubbleContent) + app._extraHtml(m, false) + '</div>' + app._quoteBubbleHtml(m, isUserGroup);
},
// === 统一消息渲染：贴纸 ===
renderStickerMessage: function(m) {
    var src = m.content ? (m.content.stickerFile || '') : (m.sticker || '');
    return '<div style="width:120px;height:120px;border-radius:8px;background:var(--bg-card);display:flex;align-items:center;justify-content:center;font-size:28px;color:var(--text-sub);overflow:hidden;"><img src="' + src + '" style="max-width:120px;max-height:120px;border-radius:8px;display:block;" onerror="this.style.display=\'none\'"></div>';
},
// === 统一消息渲染：地点 ===
renderLocationMessage: function(m, isUserGroup) {
    var locName = '';
    var locNote = '';
    if (m.content) {
        locName = m.content.locationName || '未知地点';
        locNote = m.content.locationNote || '';
    } else if (m.location) {
        locName = m.location.name || '未知地点';
        locNote = m.location.note || '';
    }
    var bubbleContent = '<div style="width:220px;background:var(--bg-card);border:1px solid var(--border-light);border-radius:4px;padding:12px;cursor:default;">' +
        '<div style="width:100%;height:50px;background:var(--bg-main);margin-bottom:10px;position:relative;overflow:hidden;border-radius:2px;">' +
            '<div style="position:absolute;bottom:40%;left:-10%;width:120%;height:1px;background:var(--text-sub);opacity:0.2;transform:rotate(6deg);"></div>' +
            '<div style="position:absolute;top:-10%;left:65%;width:1px;height:120%;background:var(--text-sub);opacity:0.2;transform:rotate(12deg);"></div>' +
            '<div style="position:absolute;top:38%;left:60%;width:5px;height:5px;background:var(--text-main);opacity:0.6;border-radius:50%;"></div>' +
        '</div>' +
        '<div style="text-align:left;"><div style="font-size:13px;color:var(--text-main);font-weight:500;">' + esc(locName) + '</div>' + (locNote ? '<div style="font-size:10px;color:var(--text-sub);margin-top:3px;opacity:0.7;">' + esc(locNote) + '</div>' : '') + '</div>' +
    '</div>';
    return bubbleContent;
},
// === 统一消息渲染：一起听歌 ===
renderMusicMessage: function(m, isUserGroup) {
    var c = m.content || {};
    var songTitle = c.songTitle || '未命名';
    var songArtist = c.songArtist || '';
    var songId = c.songId || '';
    // 从曲库找封面
    var coverImg = '';
    if (app.music && app.music.songs) {
        var sg = app.music.songs.find(function(s){return String(s.id)===String(songId);});
        if (sg) coverImg = sg._cu || sg.coverUrl || '';
    }
    var coverHtml = coverImg
        ? '<div style="width:52px;height:52px;border-radius:11px;background:url('+coverImg+') center/cover;flex:none;"></div>'
        : '<div style="width:52px;height:52px;border-radius:11px;flex:none;background:repeating-radial-gradient(circle at center,rgba(90,110,105,.14) 0 1px,rgba(255,255,255,.3) 2px 5px);display:flex;align-items:center;justify-content:center;"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#5a7868" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v2a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2V8l10-2v9"/><circle cx="7" cy="15" r="2"/><circle cx="17" cy="13" r="2"/></svg></div>';
    var html = '<div onclick="app.joinMusicFromCard(\''+escJs(songId)+'\')" style="width:232px;background:var(--bg-card);border:1px solid var(--border-light);border-radius:16px;padding:12px;cursor:pointer;display:flex;gap:11px;align-items:center;text-align:left;">' +
        coverHtml +
        '<div style="min-width:0;flex:1;">' +
            '<div style="font-size:11px;color:#7a9a8a;letter-spacing:.5px;margin-bottom:3px;">一起听歌</div>' +
            '<div style="font-size:13.5px;color:var(--text-main);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(songTitle)+'</div>' +
            (songArtist?'<div style="font-size:11px;color:var(--text-sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(songArtist)+'</div>':'') +
        '</div>' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#7a9a8a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none;"><path d="M9 18V6l10-2v10"/><circle cx="6" cy="18" r="2.4"/><circle cx="16" cy="16" r="2.4"/></svg>' +
    '</div>';
    return html;
},
// === 统一消息渲染：红包 ===
_eventStatusCapsuleHtml: function(m) {
    if (!m) return '';
    var c = m.content || {};
    var isUser = (m.sender === 'user' || m.type === 'user');
    var label = '';
    if (m.msgType === 'invite' || c.inviteText !== undefined) {
        var inviteStatus = c.inviteStatus || 'pending';
        if (inviteStatus !== 'accepted' && inviteStatus !== 'declined') return '';
        label = isUser
            ? ('你发起见面 · 对方' + (inviteStatus === 'accepted' ? '已答应' : '已婉拒'))
            : ('对方发起见面 · 你' + (inviteStatus === 'accepted' ? '已答应' : '已婉拒'));
    } else if (m.msgType === 'packet' || m.packet || c.packetAmount !== undefined) {
        var p = m.packet || c;
        var status = p.status || p.packetStatus || 'sent';
        if (status !== 'accepted' && status !== 'rejected') return '';
        var rawAmount = p.amount !== undefined ? p.amount : p.packetAmount;
        var amountNumber = Number(rawAmount);
        var amountText = rawAmount === undefined || rawAmount === null || rawAmount === ''
            ? '' : (Number.isFinite(amountNumber) ? amountNumber.toFixed(2) : String(rawAmount));
        var amountLabel = amountText ? ' ¥' + amountText : '';
        label = isUser
            ? ('你发出红包' + amountLabel + ' · 对方' + (status === 'accepted' ? '已收下' : '已退回'))
            : ('对方发出红包' + amountLabel + ' · 你' + (status === 'accepted' ? '已领取' : '已退回'));
    }
    if (!label) return '';
    return '<div class="event-status-row" aria-hidden="true"><span class="event-status-capsule">' + esc(label) + '</span></div>';
},

renderPacketMessage: function(m, isUserGroup) {
    // 兼容新旧格式
    var p = null;
    if (m.content && m.content.packetAmount !== undefined) {
        p = {
            id: m.content.packetId || 'pkt_' + m.ts,
            amount: m.content.packetAmount || '0',
            note: m.content.packetNote || '',
            status: m.content.packetStatus || 'sent'
        };
    } else if (m.packet) {
        p = m.packet;
    }
    if (!p) return '';
    var isMyPacket = isUserGroup;
    var isSettled = (p.status !== 'sent');
    var statusText = '';
    if (isMyPacket) {
        statusText = p.status === 'accepted' ? '对方已收下' : (p.status === 'rejected' ? '对方已退回' : '等待对方收款');
    } else {
        statusText = p.status === 'accepted' ? '已收入钱包' : (p.status === 'rejected' ? '已退回' : '收到转账');
    }
    var canAction = (!isMyPacket && !isSettled);
    var bubbleContent = '<div class="packet-card' + (isSettled ? ' settled' : '') + '" id="pkt-' + p.id + '" ' + (canAction ? 'onclick="app.handlePacketClick(\'' + escJs(p.id) + '\')"' : '') + ' style="width:210px;height:102px;background:linear-gradient(135deg,#b0cae3 0%,#cce0f5 100%);border-radius:12px;padding:12px 14px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;position:relative;cursor:pointer;margin:6px 0;box-shadow:inset 0 1px 1px rgba(255,255,255,0.4),0 4px 14px rgba(176,202,227,0.25);flex-shrink:0;">' +
        '<div class="p-row-top" style="display:flex;justify-content:flex-start;width:100%;"><div class="p-note" style="font-size:12px;color:#ffffff;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:300;letter-spacing:0.3px;">' + esc((p.note || (isMyPacket ? '转账' : '转账给你'))) + '</div></div>' +
        '<div class="p-row-bottom" style="display:flex;justify-content:space-between;align-items:flex-end;width:100%;">' +
            '<div class="p-status-area" style="position:relative;height:16px;">' +
                '<div class="p-hint-status" id="status-' + p.id + '" style="font-size:11px;color:rgba(255,255,255,0.85);position:absolute;left:0;bottom:0;white-space:nowrap;transition:opacity 0.3s ease,transform 0.3s ease;">' + esc(statusText) + '</div>' +
                (canAction ? '<div class="p-action-links" style="position:absolute;left:0;bottom:0;display:flex;align-items:center;white-space:nowrap;transition:opacity 0.3s ease,transform 0.3s ease;"><span class="p-opt-lnk" style="font-size:11px;color:#ffffff;font-weight:400;cursor:pointer;padding:2px 4px;text-shadow:0 1px 1px rgba(0,0,0,0.05);" onclick="app.settlePacket(\'' + escJs(p.id) + '\', \'已收入钱包\', \'收下\', event)">收下</span><span class="p-divider" style="font-size:10px;color:rgba(255,255,255,0.5);margin:0 2px;">/</span><span class="p-opt-lnk" style="font-size:11px;color:#ffffff;font-weight:400;cursor:pointer;padding:2px 4px;text-shadow:0 1px 1px rgba(0,0,0,0.05);" onclick="app.settlePacket(\'' + escJs(p.id) + '\', \'已退回\', \'退回\', event)">退回</span></div>' : '') +
            '</div>' +
            '<div class="p-amount-box" style="display:flex;align-items:baseline;color:#ffffff;line-height:1;"><span class="p-amount-num" style="font-size:25px;font-weight:300;letter-spacing:-0.5px;">' + esc(p.amount) + '</span><span class="p-amount-unit" style="font-size:11px;margin-left:3px;font-weight:300;opacity:0.9;">元</span></div>' +
        '</div>' +
    '</div>';
    return bubbleContent;
},

renderVoiceMessage: function(m, isUserGroup) {
    var hasAudio = m.content && (m.content.audio || m.content.audioId) ? true : false;
    var text = m.content && m.content.text ? m.content.text : '';
    var msgId = 'voice-' + m.ts;
    var bubbleStyle = 'padding:7px 12px;background:rgba(255,255,255,.48);backdrop-filter:blur(20px) saturate(145%);-webkit-backdrop-filter:blur(20px) saturate(145%);border-radius:16px;' + (isUserGroup ? 'border-bottom-right-radius:5px;' : 'border-top-left-radius:5px;') + 'font-size:13.5px;line-height:1.45;color:var(--text-main);border:1px solid rgba(255,255,255,.68);box-shadow:0 5px 16px rgba(35,55,50,.06),inset 0 1px 0 rgba(255,255,255,.55);';
    
    var playBtnHtml = hasAudio ? 
        '<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:none;stroke:var(--text-main);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;"><path class="play-path" d="M8 5.5v13l10-6.5-10-6.5Z"/></svg>' :
        '<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:none;stroke:var(--text-sub);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;"><path d="M8 5.5v13l10-6.5-10-6.5Z"/></svg>';
    var durationHtml = hasAudio ? '<span style="font-size:13px;font-weight:500;color:var(--text-sub);margin-left:auto;">' + (m.content.duration || '4"') + '</span>' : '<span style="font-size:13px;font-weight:500;color:var(--text-sub);margin-left:auto;">加载中...</span>';
    
    var cleanText = text.replace(/\([^)]*\)/g, '').replace(/<#[0-9.]+#>/g, '').trim();
    
    return '<div class="msg-bubble" data-ts="' + m.ts + '" style="' + bubbleStyle + '">' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
            '<div class="voice-pill voice-bubble" style="display:flex;align-items:center;gap:12px;padding:7px 12px;border-radius:12px;min-width:110px;cursor:pointer;user-select:none;height:34px;flex:1;background:rgba(255,255,255,.22);" onclick="app.togglePlayVoiceMsg(\'' + escJs(msgId) + '\')">' +
                playBtnHtml +
                '<div class="voice-wave" style="display:flex;align-items:center;gap:2px;height:18px;min-width:42px;justify-content:center;">' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:4px;opacity:.65;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:7px;opacity:.72;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:11px;opacity:.8;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:15px;opacity:.9;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:9px;opacity:.8;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:5px;opacity:.68;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:12px;opacity:.82;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:7px;opacity:.72;"></span>' +
                    '<span class="voice-bar" style="width:2px;background:var(--text-main);border-radius:2px;height:4px;opacity:.65;"></span>' +
                '</div>' +
                durationHtml +
            '</div>' +
        '</div>' +
        app._extraHtml(m, true) +
    '</div>';
},

renderChatMessages: function() {
    var box = document.getElementById('chat-detail-messages');
    if (!box) return;
    var allMs = app.chats[app.activeRoleId] || [];
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    var SHOW_COUNT = app._chatShowCount || 30;
    // 主界面只显示：普通聊天消息（无callId）+ 通话标签（call_record）。
    // 通话中的具体对话（带callId）折叠进灰色标签，点标签进入查看；记忆/上下文不受影响。
    var visibleMsgs = allMs.filter(function(m) {
        var inCall = m.content && m.content.callId;
        return !inCall || m.msgType === 'call_record';
    });
    var displayMsgs = visibleMsgs.slice(-SHOW_COUNT);
    var hasMore = visibleMsgs.length > SHOW_COUNT;
    
    // --- 第0步：清洗消息数据（防止渲染崩溃） ---
    for (var ci = 0; ci < displayMsgs.length; ci++) {
        var cm = displayMsgs[ci];
        if (!cm.ts) cm.ts = Date.now() - (displayMsgs.length - ci) * 1000;
        if (!cm.msgType) cm.msgType = 'text';
        if (!cm.content) cm.content = { text: cm.text || '' };
        if (!cm.sender) cm.sender = cm.type === 'user' ? 'user' : 'ai';
    }
    
    // --- 第一步：分组 ---
    var groups = [];
    for (var i = 0; i < displayMsgs.length; i++) {
        var m = displayMsgs[i];
        var isUser = (m.type === 'user' || m.sender === 'user');
        var sender = isUser ? 'user' : 'ai';
        if (m.msgType === 'state_update' || m.msgType === 'call_record' || m.type === 'system' || m.sender === 'system') sender = 'system';
        
        if (groups.length === 0) {
            groups.push({ sender: sender, msgs: [m], firstTs: m.ts });
        } else {
            var lastGroup = groups[groups.length - 1];
            var lastMsg = lastGroup.msgs[lastGroup.msgs.length - 1];
            var timeDiff = m.ts - lastMsg.ts;
            var isSameSender = (lastGroup.sender === sender);
            var within5min = (timeDiff <= 300000);
            
            if (sender === 'system' || lastGroup.sender === 'system') {
                groups.push({ sender: sender, msgs: [m], firstTs: m.ts });
            } else if (isSameSender && within5min) {
                lastGroup.msgs.push(m);
            } else {
                groups.push({ sender: sender, msgs: [m], firstTs: m.ts });
            }
        }
    }
    
    // --- 第二步：获取用户和角色头像 ---
    var userAvatar = app.user.avatar || '';
    var roleAvatar = app._ceAvatar(role);
    function getAvatarSrc(avatarField) {
    if (!avatarField) return '';
    if (avatarField.startsWith('data:')) return avatarField;
    if (avatarField.startsWith('img_')) return ''; // 标记为 IndexedDB ID，需要异步加载
    return avatarField;
    }
    var roleName = app._ceName(role) ? app._ceName(role).charAt(0) : '?';
    
    // --- 第三步：生成 HTML ---
    var html = '';
    if (hasMore) {
        html += '<div id="chat-load-more" style="text-align:center;color:var(--text-sub);padding:12px;font-size:13px;cursor:pointer;" onclick="app._chatShowCount = (app._chatShowCount||30) + 20; app.renderChatMessages();">↑ 查看更多历史消息</div>';
    }
    
    // 辅助函数：格式化时间
    function formatTime(ts) {
        var d = new Date(ts);
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        var mon = months[d.getMonth()];
        var day = d.getDate();
        var hrs = d.getHours();
        var ampm = hrs >= 12 ? 'PM' : 'AM';
        hrs = hrs % 12 || 12;
        var mins = String(d.getMinutes()).padStart(2, '0');
        return { date: mon + ' ' + day, time: String(hrs).padStart(2, '0') + ':' + mins + ' ' + ampm };
    }
    function plainImageMsg(x) {
        return x && x.msgType === 'image' && x.content && x.content.imageId && !x.content.pending && !x.content.failed;
    }
    
    for (var g = 0; g < groups.length; g++) {
        var group = groups[g];
        var isUserGroup = (group.sender === 'user');
        var firstMsg = group.msgs[0];
        var isCallRecGroup = group.msgs.every(function(m) { return m.msgType === 'call_record'; });
        if (isCallRecGroup) {
            for (var ck = 0; ck < group.msgs.length; ck++) {
                var cm = group.msgs[ck];
                var callId = cm.content && cm.content.callId;
                var callDur = cm.content ? (cm.content.duration || 0) : 0;
                var callRecord = (app.callRecords || []).find(function(r) { return r.id === callId; }) || {};
                var callDirectionText = callRecord.status === 'ringing' ? '对方拨来了电话' : (callRecord.status === 'missed' ? '未接来电' : (callRecord.status === 'rejected' ? '已拒接来电' : (callRecord.status === 'declined' ? '对方未接通' : (callRecord.direction === 'incoming' ? '语音来电' : '语音通话'))));
                var callTimeText = callRecord.startTime ? formatTime(callRecord.startTime).time : formatTime(cm.ts).time;
                var callTs = cm.ts;
                var callSelected = app.isMessageSelected && app.isMessageSelected(callTs);
                html += '<div class="msg-menu-wrapper call-record-wrapper" data-ts="' + callTs + '" data-msgtype="call" style="display:flex;width:100%;box-sizing:border-box;justify-content:' + 'center' + ';padding:1px 0;" oncontextmenu="event.preventDefault();app.showMessageMenu(' + callTs + ', \'call\')" ontouchstart="app._touchStartMsg(event,' + callTs + ', \'call\')" ontouchend="app._touchEndMsg(event,' + callTs + ', \'call\')"><div class="call-record-message' + (callSelected ? ' multi-selected' : '') + '" role="button" tabindex="0" onclick="if(app.isMultiSelectMode){app.toggleMessageSelection(' + callTs + ')}else{app.openCallRecord(\'' + escJs(callId) + '\')}" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();if(app.isMultiSelectMode){app.toggleMessageSelection(' + callTs + ')}else{app.openCallRecord(\'' + escJs(callId) + '\')}}"><span class="call-record-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.7-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.8 2.6a2 2 0 0 1-.5 2.1L8 9.7a16 16 0 0 0 6.3 6.3l1.3-1.3a2 2 0 0 1 2.1-.5c.8.4 1.7.7 2.6.8a2 2 0 0 1 1.7 1.9Z"/></svg></span><span class="call-record-copy"><span class="call-record-title">' + callDirectionText + '</span><span class="call-record-meta">' + (callRecord.status === 'completed' ? app._phoneFormatDuration(callDur) + ' · 查看记录' : callTimeText) + '</span></span></div></div>';
            }
            continue;
        }
        // 压缩中立消息只保留文字 pill：不带头像/时间，普通点击无交互，长按仍可删除提示。
        var memoryNotice = group.msgs.length === 1 && group.msgs[0].msgType === 'state_update' && group.msgs[0].content && group.msgs[0].content.historyNotice ? group.msgs[0] : null;
        if (memoryNotice) {
            var memoryNoticeText = memoryNotice.content.text || '记忆压缩';
            html += '<div class="memory-compress-notice" style="width:100%;box-sizing:border-box;text-align:center;padding:4px 0;margin:2px auto 12px;cursor:default;user-select:none;-webkit-user-select:none;" oncontextmenu="event.preventDefault();app.showMessageMenu(' + memoryNotice.ts + ', \'state_update\')" ontouchstart="app._touchStartMsg(event,' + memoryNotice.ts + ', \'state_update\')" ontouchend="app._touchEndMsg(event,' + memoryNotice.ts + ', \'state_update\')"><span style="display:inline-block;background:rgba(128,128,128,0.15);padding:5px 16px;border-radius:20px;font-size:12px;color:var(--text-sub);letter-spacing:0.3px;">' + esc(memoryNoticeText) + '</span></div>';
            continue;
        }
        var timeObj = formatTime(firstMsg.ts);
        
        // 头像和角色的判断
        var avatarHtml = '';
        if (isUserGroup) {
    var userAvatarSrc = getAvatarSrc(userAvatar);
    if (userAvatarSrc) {
        avatarHtml = '<img src="' + userAvatarSrc + '" style="width:44px;height:44px;border-radius:8px;object-fit:cover;flex-shrink:0;background:#E6ECF1;display:block;">';
    } else if (userAvatar && userAvatar.startsWith('img_')) {
        avatarHtml = '<img src="" data-imgid="' + userAvatar + '" class="avatar-load-target" style="width:44px;height:44px;border-radius:8px;object-fit:cover;flex-shrink:0;background:#E6ECF1;display:none;" onerror="this.style.display=\'none\'"><span class="avatar-placeholder" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:8px;background:#E6ECF1;font-size:18px;color:#888;flex-shrink:0;">你</span>';
    } else {
        avatarHtml = '<div style="width:44px;height:44px;border-radius:8px;background:#E6ECF1;display:flex;align-items:center;justify-content:center;font-size:18px;color:#888;flex-shrink:0;">你</div>';
    }
} else {
    var roleAvatarSrc = getAvatarSrc(roleAvatar);
    if (roleAvatarSrc) {
        avatarHtml = '<img src="' + roleAvatarSrc + '" style="width:44px;height:44px;border-radius:8px;object-fit:cover;flex-shrink:0;background:#E6ECF1;display:block;">';
    } else if (roleAvatar && roleAvatar.startsWith('img_')) {
        avatarHtml = '<img src="" data-imgid="' + roleAvatar + '" class="avatar-load-target" style="width:44px;height:44px;border-radius:8px;object-fit:cover;flex-shrink:0;background:#E6ECF1;display:none;" onerror="this.style.display=\'none\'"><span class="avatar-placeholder" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:8px;background:#E6ECF1;font-size:18px;color:#888;flex-shrink:0;" >' + esc(roleName) + '</span>';
    } else {
        avatarHtml = '<div style="width:44px;height:44px;border-radius:8px;background:#E6ECF1;display:flex;align-items:center;justify-content:center;font-size:18px;color:#888;flex-shrink:0;" >' + esc(roleName) + '</div>';
    }
}
        
        var align = isUserGroup ? 'flex-end' : 'flex-start';
        var direction = isUserGroup ? 'row-reverse' : 'row';
        
        html += '<div class="msg-wrapper" style="display:flex;flex-direction:column;width:100%;max-width:100%;margin-bottom:16px;" data-group-ts="' + firstMsg.ts + '">';
        html += '<div class="msg-header" style="display:flex;align-items:flex-end;gap:10px;width:100%;margin-bottom:4px;' + (isUserGroup ? 'flex-direction:row-reverse;' : '') + '">';
        html += avatarHtml;
        html += '<div class="msg-time" style="display:flex;flex-direction:column;' + (isUserGroup ? 'align-items:flex-end;' : 'align-items:flex-start;') + '">';
        html += '<div class="time-date" style="font-family:-apple-system,BlinkMacSystemFont,\'SF Pro Text\',sans-serif;font-size:10px;font-weight:300;color:var(--text-sub);letter-spacing:0.02em;line-height:1.2;">' + timeObj.date + '</div>';
        html += '<div class="time-hour" style="font-family:-apple-system,BlinkMacSystemFont,\'SF Pro Text\',sans-serif;font-size:10px;font-weight:300;color:var(--text-sub);letter-spacing:0.02em;line-height:1.2;margin-top:1px;">' + timeObj.time + '</div>';

        html += '</div></div>'; // msg-header end
        
        // 气泡组
        html += '<div class="bubbles-group" style="display:flex;flex-direction:column;gap:6px;width:100%;' + (isUserGroup ? 'align-items:flex-end;' : 'align-items:flex-start;') + '">';
        
        for (var k = 0; k < group.msgs.length; k++) {
            var m = group.msgs[k];
            var bubbleContent = '';
            var bubbleStyle = '';
            var extraClass = isUserGroup ? 'me' : 'ai';
            
// --- 统一消息类型判断 ---
var msgType = m.msgType;
if (!msgType) {
    if (m.packet) msgType = 'packet';
    else if (m.location) msgType = 'location';
    else if (m.sticker) msgType = 'sticker';
    else if (m.voice) msgType = 'voice';
    else msgType = 'text';
}

// 状态更新提示条：直接渲染，不走气泡布局
if (msgType === 'state_update') {
    var stateText = m.content ? (m.content.text || '状态更新') : '状态更新';
    var _dbgBubble = app._isHistDebugBubble(m);
    var _dbgSpan = 'display:inline-block;max-width:88%;background:rgba(128,128,128,0.15);padding:8px 12px;border-radius:14px;font-size:12px;color:var(--text-sub);letter-spacing:0.3px;white-space:pre-wrap;text-align:left;line-height:1.5;word-break:break-word;';
    var _normSpan = 'display:inline-block;background:rgba(128,128,128,0.15);padding:5px 18px;border-radius:20px;font-size:12px;color:var(--text-sub);letter-spacing:0.3px;';
    html += '<div style="text-align:center;padding:4px 0;margin:6px auto;cursor:pointer;user-select:none;" onclick="app.openRoleSettings()" oncontextmenu="event.preventDefault();app.showMessageMenu(' + m.ts + ', \'state_update\')" ontouchstart="app._touchStartMsg(event,' + m.ts + ', \'state_update\')" ontouchend="app._touchEndMsg(event,' + m.ts + ', \'state_update\')"><span style="' + (_dbgBubble ? _dbgSpan : _normSpan) + '">' + esc(stateText) + '</span></div>';
    continue;
}

switch (msgType) {
    case 'packet':
        var packetHtml = app.renderPacketMessage(m, isUserGroup);
        html += app._wrapMessageWithMenu(packetHtml, m.ts, 'packet', m.ts);
        html += app._eventStatusCapsuleHtml(m);
        break;
    case 'location':
        var locHtml = app.renderLocationMessage(m, isUserGroup);
        html += app._wrapMessageWithMenu(locHtml, m.ts, 'location', m.ts);
        break;
    case 'music':
        var musicHtml = app.renderMusicMessage(m, isUserGroup);
        html += app._wrapMessageWithMenu(musicHtml, m.ts, 'music', m.ts);
        break;
    case 'sticker':
        var stickerHtml = app.renderStickerMessage(m);
        html += app._wrapMessageWithMenu(stickerHtml, m.ts, 'sticker', m.ts);
        break;
    case 'invite': {
        html += app._wrapMessageWithMenu(app._inviteCardHtml(m), m.ts, 'invite', m.ts);
        html += app._eventStatusCapsuleHtml(m);
        break;
    }
    case 'image': {
        var imageContent = m.content || {};
        if (imageContent.pending) { html += app._photoPendingHtml(imageContent); break; }
        if (imageContent.failed) { html += app._photoFailedHtml(imageContent, m.ts); break; }

        var runStart = k;
        while (runStart > 0 && plainImageMsg(group.msgs[runStart - 1])) runStart--;
        if (k !== runStart) continue;

        var runMsgs = [], runIds = [];
        for (var ri = runStart; ri < group.msgs.length && plainImageMsg(group.msgs[ri]); ri++) {
            runMsgs.push(group.msgs[ri]);
            runIds.push(group.msgs[ri].content.imageId);
        }
        var idsJson = escJs(JSON.stringify(runIds));
        var stackHtml = '<div class="ms-group" data-ms-ids="' + idsJson + '">'
            + '<button class="ms-toggle" type="button" data-ms-toggle>展开</button>'
            + '<div class="ms-stage" data-ms-stage data-ms-ids="' + idsJson + '"></div>'
            + '<div class="ms-list" data-ms-list hidden></div>'
            + '</div>';
        html += app._wrapMessageWithMenu(stackHtml, m.ts, 'image', m.ts);

        var firstText = runMsgs[0] && runMsgs[0].content && runMsgs[0].content.text;
        if (firstText) {
            var imgTextHtml = '<div class="msg-bubble" style="padding:7px 12px;background:' + (isUserGroup ? 'var(--bubble-me)' : 'var(--bubble-char)') + ';border-radius:12px;font-size:13.5px;line-height:1.45;color:var(--text-main);word-wrap:break-word;max-width:85%;border:1px solid var(--border-light);margin-top:4px;">' + app.richText(firstText) + '</div>';
            html += app._wrapMessageWithMenu(imgTextHtml, m.ts, 'text', m.ts);
        }
        break;
    }
    case 'voice':
        var voiceHtml = app.renderVoiceMessage(m, isUserGroup);
        html += app._wrapMessageWithMenu(voiceHtml, m.ts, 'voice', m.ts);
        break;
   case 'system_event':
    var fullText = m.content ? (m.content.text || '') : '';
    var displayText = '有新动态';
    if (fullText.indexOf('生活事件') !== -1) {
        displayText = '有新事件';
    } else if (fullText.indexOf('互动心情') !== -1) {
        displayText = '心情有变化';
    }
    html += '<div style="text-align:center;padding:4px 0;margin:6px auto;"><span style="display:inline-block;background:rgba(128,128,128,0.12);padding:4px 16px;border-radius:20px;font-size:12px;color:var(--text-sub);cursor:pointer;user-select:none;letter-spacing:0.3px;" onclick="app.showModal(\'日志更新\', \'' + escJs(fullText) + '\', \'确定\')">' + displayText + '</span></div>';
    break;

    default:
        var textHtml = app.renderTextMessage(m, isUserGroup, role);
        html += app._wrapMessageWithMenu(textHtml, m.ts, 'text', m.ts);
        break;
}
        }
        
        html += '</div>'; // bubbles-group end
        html += '</div>'; // msg-wrapper end
    }
    
box.innerHTML = html;
box.scrollTop = box.scrollHeight;
if (app._initMediaStacks) app._initMediaStacks();

// 异步加载 IndexedDB 头像
setTimeout(function() {
    var imgs = box.querySelectorAll('.avatar-load-target');
    imgs.forEach(function(img) {
        var imgId = img.getAttribute('data-imgid');
        if (imgId) {
            app.imageDB.get(imgId).then(function(data) {
                if (data) {
                    img.src = data;
                    img.style.display = 'block';
                    var placeholder = img.parentElement.querySelector('.avatar-placeholder');
                    if (placeholder) placeholder.style.display = 'none';
                } else {
                    img.style.display = 'none';
                }
            }).catch(function() {
                img.style.display = 'none';
            });
        }
    });
}, 200);
app._hydrateChatImages();
app._updateMemoryProgressRing(role);

},

// === 统一消息解析：解析 AI 回复中的指令 ===
// 卡片标记容错归一化：全角/变体标记统一为标准半角；
// 无标记但有明确"发送动作+金额(红包)/地名(位置)"时，代码层强制转成卡片；
// 仅提到"红包/位置"字样而没有金额或发送动作时，保持普通文字，不弹卡片。
_normalizeCardMarkers: function(rawReply) {
    var t = String(rawReply == null ? '' : rawReply);
    try {
        t = t.replace(/［/g, '[').replace(/］/g, ']');
        // 全角【标签】归一化
        t = t.replace(/【\s*([^】]*?)\s*】/g, function(m, inner) {
            if (/红包|转账|吉利|压岁钱/.test(inner)) return '[红包]';
            if (/位置|地点|定位|地址|地图/.test(inner)) return '[位置]';
            if (/听歌|歌曲|音乐/.test(inner)) return '[听歌]';
            if (/表情|贴纸/.test(inner)) return '[表情包]';
            return m;
        });
        // 半角变体
        t = t.replace(/\[\s*(?:微信)?\s*(?:红包|转账|吉利钱|压岁钱)\s*\]/g, '[红包]');
        t = t.replace(/\[\s*(?:位置|地点|定位|地址|地图)\s*\]/g, '[位置]');
        t = t.replace(/\[\s*(?:听歌|歌曲|音乐)\s*\]/g, '[听歌]');
        t = t.replace(/\[\s*(?:表情包|表情|贴纸)\s*\]/g, '[表情包]');

        // 无标记红包：必须同时出现"红包/转账等关键词"和"金额"，且不是否定语境
        if (!/\[红包\]/.test(t)) {
            var reA = /((?:给你|我|这就|现在|马上)?(?:发|塞|转|给)(?:了|过|个|给你)?(?:个)?(?:微信)?(?:红包|吉利钱|压岁钱|转账)|(?:红包|吉利钱|压岁钱|转账))[^0-9\n\[\]]{0,8}?([0-9]+(?:\.[0-9]{1,2})?)\s*[元块]?\s*([一-龥A-Za-z0-9]{0,10})?/;
            var reB = /([0-9]+(?:\.[0-9]{1,2})?)\s*[元块]?(?:的)?(?:红包|吉利钱|压岁钱|转账)/;
            var mA = t.match(reA);
            var mB = !mA && t.match(reB);
            var pm = mA || mB;
            if (pm) {
                var head = t.substring(Math.max(0, pm.index - 6), pm.index + 2);
                if (!/(?:不|没|别|算了|没有|不想)/.test(head)) {
                    var amt = mA ? pm[2] : pm[1];
                    var note = mA ? (pm[3] || '') : '';
                    note = note.replace(/^(?:的|了|给|哈|哦|吧|呢|呀|啊|收|点|一|下|啦|嘛)+$/g, '').trim();
                    t = t.replace(pm[0], '\n[红包]' + amt + (note ? ' ' + note : '') + '\n');
                }
            }
        }
        // 无标记红包：明确"红包已发"的陈述但漏了金额（如"给你发了个红包，收一下"），也强制转卡片
        if (!/\[红包\]/.test(t)) {
            var reDecl = /(?:给你|我|这就|现在|马上)?(?:发|塞)(?:了|过|给|个)(?:个)?(?:微信)?(?:红包|吉利钱|压岁钱)(?:给你)?(?:[，,。\s]*)(?:收一下|收下|记得收|记得领|点一下|领取|查收)?/;
            var dm = t.match(reDecl);
            if (dm && !/[吗?？么]/.test(t) && !/(?:不|没|别|算了|没有|不想|想不|要不要|好不好|可以吗)/.test(t.substring(Math.max(0, dm.index - 8), dm.index))) {
                t = t.replace(dm[0], '\n[红包]\n');
            }
        }
        // 无标记位置：必须有"发/定位/给位置"动作 + 地名
        if (!/\[位置\]/.test(t)) {
            var reL = /(?:给你|我|这就|现在|马上)?(?:发|甩|丢|给)(?:了|过|个)?(?:个)?(?:位置|定位|地址)(?:给你)?(?:\s*[：:，,、])?\s*([一-龥A-Za-z0-9]{2,12})/;
            var lm = t.match(reL);
            if (lm) {
                var lhead = t.substring(Math.max(0, lm.index - 6), lm.index + 2);
                if (!/(?:不|没|别|算了|没有|不想)/.test(lhead)) {
                    t = t.replace(lm[0], '\n[位置]' + lm[1] + '\n');
                }
            }
        }
    } catch (e) { return String(rawReply || ''); }
    return t;
},
// 卡片已生成时，去掉文字里重复的"我给你发了个红包，收一下"这类播报语，避免又说又发卡
_stripCardAnnouncement: function(text) {
    var x = String(text == null ? '' : text);
    x = x.replace(/(?:我|这就|现在|马上)?(?:给你)?(?:发|塞|转|给)(?:了|过|个|给你)?(?:个)?(?:微信)?(?:红包|吉利钱|压岁钱|转账)(?:给你)?[，。！？!?、\s~～]*(?:收一下|收下|记得收|记得领|点一下|查收|领一下|哈|哦|吧|呢|呀|啊|啦|嘛|～|~)*/g, '');
    x = x.replace(/(?:我|这就|现在|马上)?(?:给你)?(?:发|甩|丢|给)(?:了|过|个)?(?:个)?(?:位置|定位|地址)(?:给你)?[，。！？!?、\s~～]*(?:收一下|收下|你看下|看一下|查收|哈|哦|吧|呢|呀|啊|～|~)*/g, '');
    return x.replace(/^[，。！？!?、\s~～]+|[，。！？!?、\s~～]+$/g, '').trim();
},
parseAIResponse: function(reply, role) {
    reply = app._normalizeCardMarkers(reply);
    var result = {
        type: 'text',
        cleanReply: '',
        packetMatch: null,
        locMatch: null,
        hasAccept: false,
        hasReject: false,
        shouldSendPacket: false,
        shouldSendLocation: false,
        messages: []
    };
    // 字符宽度：中文/全角算 1，英文/数字/半角算 0.5（2 个英文 ≈ 1 个中文）
    function charWidth(str) {
        if (!str) return 0;
        var w = 0;
        for (var ci = 0; ci < str.length; ci++) {
            var code = str.charCodeAt(ci);
            if (code >= 0x2E80 && code <= 0x9FFF) { w += 1; } // CJK 中文
            else if (code >= 0xFF00 && code <= 0xFFEF) { w += 1; } // 全角
            else { w += 0.5; } // 英文/数字/半角
        }
        return w;
    }
    // 按宽度截断字符串（不切断中文，按字符逐个累加）
    function truncateByWidth(str, maxWidth) {
        if (!str) return '';
        var w = 0;
        var out = '';
        for (var ci = 0; ci < str.length; ci++) {
            var code = str.charCodeAt(ci);
            var cw = (code >= 0x2E80 && code <= 0x9FFF) || (code >= 0xFF00 && code <= 0xFFEF) ? 1 : 0.5;
            if (w + cw > maxWidth) break;
            w += cw;
            out += str.charAt(ci);
        }
        return out;
    }
    // 红包金额格式化：保留 2 位小数，最大 999999.99
    function formatPacketAmount(amountStr) {
        var num = parseFloat(amountStr);
        if (isNaN(num) || num < 0) num = 0;
        if (num > 999999.99) num = 999999.99;
        return num.toFixed(2);
    }
    // 支持 [红包]金额 备注 和 [位置]地点 备注 / [地点]地点 备注 格式
    // 文本和卡片禁止混用：穿插时自动拆成独立段，每段单独发送
    var segments = [];
    var segRegex = /\[红包\]([^\[\]\n]*)|\[(?:位置|地点)\]([^\[\]\n]*)|\[听歌\]([^\[\]\n]*)|\[表情包\]([^\[\]\n]*)|([^\[\]]+)/g;
    var segMatch;
    while ((segMatch = segRegex.exec(reply)) !== null) {
        if (segMatch[1] !== undefined) {
            // 红包段
            var pRaw = segMatch[1].trim();
            var pAmount = '0.00';
            var pNote = '转账给你';
            var pAmtMatch = pRaw.match(/([\d.]+)\s*元?/);
            if (pAmtMatch) {
                pAmount = formatPacketAmount(pAmtMatch[1]);
                pNote = pRaw.replace(/([\d.]+)\s*元?/, '').trim() || '转账给你';
            } else {
                pNote = pRaw || '转账给你';
            }
            // 红包备注限制：宽度不超过 10（最多 10 个中文 / 20 个英文）
            pNote = truncateByWidth(pNote, 10);
            segments.push({ type: 'packet', amount: pAmount, note: pNote });
        } else if (segMatch[2] !== undefined) {
            // 位置段
            var lRaw = segMatch[2].trim();
            var lName = lRaw;
            var lNote = '';
            var lSpace = lRaw.search(/\s+/);
            if (lSpace > 0) {
                lName = lRaw.substring(0, lSpace).trim();
                lNote = lRaw.substring(lSpace).trim();
            }
            // 位置地点名限制：宽度不超过 5（最多 5 个中文 / 10 个英文）
            lName = truncateByWidth(lName, 5);
            // 位置备注限制：宽度不超过 10（最多 10 个中文 / 20 个英文）
            lNote = truncateByWidth(lNote, 10);
            segments.push({ type: 'location', name: lName, note: lNote });
        } else if (segMatch[3] !== undefined) {
            // 听歌段
            var muRaw = segMatch[3].trim();
            segments.push({ type: 'music', query: muRaw });
        } else if (segMatch[4] !== undefined) {
            // 表情包段
            var stRaw = segMatch[4].trim();
            segments.push({ type: 'sticker', query: stRaw });
        } else if (segMatch[5] !== undefined && segMatch[5].trim().length > 0) {
            // 文本段
            segments.push({ type: 'text', text: segMatch[5].trim() });
        }
    }
    // 若存在卡片，清理文字段里重复的"我发了个红包/位置"播报语；清理后为空则删除该文字段
    var _hasAnyCardSeg = segments.some(function (s) { return s.type !== 'text'; });
    if (_hasAnyCardSeg) {
        for (var _sc = 0; _sc < segments.length; _sc++) {
            if (segments[_sc].type === 'text') segments[_sc].text = app._stripCardAnnouncement(segments[_sc].text);
        }
        segments = segments.filter(function (s) { return !(s.type === 'text' && !s.text); });
    }
    // 如果分段解析出了卡片，就用分段结果（这是最可靠的方案）
    var hasCardSegment = false;
    for (var si = 0; si < segments.length; si++) {
        if (segments[si].type === 'packet' || segments[si].type === 'location' || segments[si].type === 'music' || segments[si].type === 'sticker') {
            hasCardSegment = true;
            break;
        }
    }
    if (hasCardSegment) {
        result.messages = segments;
        // 兼容旧的单卡片字段（供 sendMessage 旧分支使用）
        for (var si2 = 0; si2 < segments.length; si2++) {
            var seg = segments[si2];
            if (seg.type === 'packet' && !result.shouldSendPacket) {
                result.packetMatch = [null, seg.amount, seg.note];
                result.shouldSendPacket = true;
                result.type = 'packet';
            } else if (seg.type === 'location' && !result.shouldSendLocation) {
                result.locMatch = [null, seg.name, seg.note];
                result.shouldSendLocation = true;
                result.type = 'location';
            }
        }
        // cleanReply 只保留纯文本段（供语音判断用）
        var textOnly = [];
        for (var si3 = 0; si3 < segments.length; si3++) {
            if (segments[si3].type === 'text') textOnly.push(segments[si3].text);
        }
        result.cleanReply = textOnly.join('。');
        return result;
    }
    // 尝试解析新格式：查找所有 <MESSAGE>...</MESSAGE> 块（兼容旧数据）
    var messageBlocks = reply.match(/<MESSAGE>[\s\S]*?<\/MESSAGE>/g);
    if (messageBlocks && messageBlocks.length > 0) {
        var parsedMessages = [];
        var hasPacket = false;
        var hasLocation = false;
        var textParts = [];
        for (var i = 0; i < messageBlocks.length; i++) {
            var block = messageBlocks[i];
            var typeMatch = block.match(/<TYPE>(.*?)<\/TYPE>/);
            var contentMatch = block.match(/<CONTENT>([\s\S]*?)<\/CONTENT>/);
            if (typeMatch && contentMatch) {
                var msgType = typeMatch[1].trim().toUpperCase();
                var msgContent = contentMatch[1].trim();
                if (msgType === 'TEXT') {
                    textParts.push(msgContent);
                } else if (msgType === 'PACKET') {
                    try {
                        var packetData = JSON.parse(msgContent);
                        result.packetMatch = [null, packetData.amount || '0', packetData.note || '转账给你'];
                        result.shouldSendPacket = true;
                        hasPacket = true;
                    } catch(e) {
                        textParts.push('[红包格式错误]');
                    }
                } else if (msgType === 'LOCATION') {
                    try {
                        var locData = JSON.parse(msgContent);
                        result.locMatch = [null, locData.name || '未知地点', locData.note || ''];
                        result.shouldSendLocation = true;
                        hasLocation = true;
                    } catch(e) {
                        textParts.push('[地点格式错误]');
                    }
                } else {
                    textParts.push(msgContent);
                }
            }
        }
        if (textParts.length > 0) {
            result.cleanReply = textParts.join('。');
        }
        if (hasPacket) {
            result.type = 'packet';
        } else if (hasLocation) {
            result.type = 'location';
        } else if (textParts.length > 0) {
            result.type = 'text';
            result.cleanReply = textParts.join('。');
        } else {
            result.type = 'text';
            result.cleanReply = reply.replace(/<[^>]+>/g, '').trim();
        }
        return result;
    }
    // 兜底：如果没有 <MESSAGE> 标签，尝试用旧的 [ACTION_PACKET] 和 [LOCATION] 格式（兼容旧数据）
    var packetMatch = reply.match(/\[ACTION_PACKET:\s*([\d.]+)(?:\s*\|\s*([^\]]+))?\]/);
    var locMatch = reply.match(/\[LOCATION:\s*([^|\]]+)(?:\|([^\]]*))?\]/);
    var hasReject = reply.indexOf('[ACTION_REJECT]') !== -1 || reply.indexOf('[退回红包]') !== -1;
    var hasAccept = reply.indexOf('[ACCEPT]') !== -1 || reply.indexOf('[收到红包]') !== -1 || reply.indexOf('[接收红包]') !== -1;
    var cleanReply = reply
        .replace(/\[ACTION_PACKET:[^\]]+\]/g, '')
        .replace(/\[LOCATION:[^\]]+\]/g, '')
        .replace(/\[[A-Z]+:[^\]]*\]/g, '')
        .replace(/\[(ACCEPT|REJECT|退回红包|收到红包|接收红包|红包回赠:[^\]]+)\]/g, '')
        .trim();
    if (packetMatch) {
        result.type = 'packet';
        result.packetMatch = packetMatch;
        result.cleanReply = cleanReply;
        result.hasAccept = hasAccept;
        result.hasReject = hasReject;
        result.shouldSendPacket = true;
    } else if (locMatch) {
        result.type = 'location';
        result.locMatch = locMatch;
        result.cleanReply = cleanReply;
        result.shouldSendLocation = true;
    } else {
        // 兜底识别：即使 AI 没写标准标记，只要明确表达了红包/地点意图，也强制转成对应卡片
        var packetIntent = reply.match(/红包[：:\s]*([\d.]+)\s*元?/);
        var locIntent = reply.match(/地点[：:\s]*([^，。！？!?\n]+)/);
        if (packetIntent) {
            result.type = 'packet';
            result.packetMatch = [null, packetIntent[1], '转账给你'];
            result.cleanReply = cleanReply.replace(/红包[：:\s]*[\d.]+\s*元?/g, '').trim();
            result.shouldSendPacket = true;
        } else if (locIntent) {
            result.type = 'location';
            result.locMatch = [null, locIntent[1].trim(), ''];
            result.cleanReply = cleanReply.replace(/地点[：:\s]*[^，。！？!?\n]+/g, '').trim();
            result.shouldSendLocation = true;
        } else {
            result.type = 'text';
            result.cleanReply = cleanReply;
        }
    }
    return result;
},

_hydrateChatImages: function() {
    document.querySelectorAll('#chat-detail-messages img[data-chat-image-id]').forEach(function(img) {
        var id = img.getAttribute('data-chat-image-id'); if (!id || img.getAttribute('data-loaded') === '1') return;
        img.setAttribute('data-loaded', '1');
        app.imageDB.get(id).then(function(data) { if (data && img.isConnected) img.src = app._imgSrcOf(data); else if (img.isConnected) img.removeAttribute('data-loaded'); }).catch(function() { if (img.isConnected) img.removeAttribute('data-loaded'); });
    });
},

previewChatImage: function(imageId) {
    app.openMediaViewer([imageId], 0);
},

_loadMsImage: function(img) {
    var id = img.getAttribute('data-ms-image-id');
    if (!id || img.getAttribute('data-ms-loaded') === '1') return;
    img.setAttribute('data-ms-loaded', '1');
    app.imageDB.get(id).then(function(data) {
        if (data && img.isConnected) img.src = app._imgSrcOf(data);
        else if (img.isConnected) img.removeAttribute('data-ms-loaded');
    }).catch(function() { if (img.isConnected) img.removeAttribute('data-ms-loaded'); });
},

_applyStackLayout: function(state) {
    var o = { peek: 12, peekStep: 10, rotStep: 2, scaleStep: .07 };
    state.cards.forEach(function(card, i) {
        var t, z, op = 1;
        if (i < state.cur) {
            var d = state.cur - i;
            t = 'translateX(' + (-o.peek - (d - 1) * o.peekStep) + 'px) rotate(' + (-o.rotStep * d) + 'deg) scale(' + (1 - o.scaleStep * d) + ')';
            z = 40 - d; op = d > 2 ? 0 : 1;
        } else if (i === state.cur) {
            t = 'translateX(0)'; z = 100;
        } else {
            var d2 = i - state.cur;
            t = 'translateX(' + (o.peek + (d2 - 1) * o.peekStep) + 'px) rotate(' + (o.rotStep * d2) + 'deg) scale(' + (1 - o.scaleStep * d2) + ')';
            z = 100 - d2; op = d2 > 2 ? 0 : 1;
        }
        card.style.transform = t; card.style.zIndex = z; card.style.opacity = op;
    });
},

_bindStackGesture: function(state) {
    var st = state.stage;
    var sx = 0, sy = 0, moved = false, dragging = false, horizontal = false;
    var lastX = 0, lastT = 0, velX = 0;
    st.addEventListener('pointerdown', function(e) {
        sx = e.clientX; sy = e.clientY; lastX = sx; lastT = e.timeStamp;
        moved = false; dragging = false; horizontal = false; velX = 0;
        st.classList.add('pressing');
        try { st.setPointerCapture(e.pointerId); } catch (_) {}
    });
    st.addEventListener('pointermove', function(e) {
        if (!sx) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (!moved && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
            moved = true; horizontal = Math.abs(dx) > Math.abs(dy);
        }
        if (!moved || !horizontal) return;
        e.preventDefault(); dragging = true;
        if (e.timeStamp > lastT) velX = .7 * ((e.clientX - lastX) / (e.timeStamp - lastT)) + .3 * velX;
        lastX = e.clientX; lastT = e.timeStamp;
        var w = st.offsetWidth || 150;
        var cur = state.cur, curCard = state.cards[cur], prev = state.cards[cur - 1], next = state.cards[cur + 1];
        var resist = (cur === 0 && dx > 0) || (cur === state.ids.length - 1 && dx < 0) ? .35 : 1;
        var dragX = dx * resist;
        state.cards.forEach(function(c) { c.style.transition = 'none'; });
        if (curCard) curCard.style.transform = 'translateX(' + dragX + 'px) scale(' + (1 - Math.min(.05, Math.abs(dragX) / w * .05)) + ')';
        if (prev) prev.style.transform = 'translateX(' + (-w + dragX) + 'px) scale(.93)';
        if (next) next.style.transform = 'translateX(' + (w + dragX) + 'px) scale(.93)';
    });
    st.addEventListener('pointerup', function() {
        if (!sx) return;
        var dx = 0;
        if (dragging) {
            dx = (state.cards[state.cur] ? 0 : 0);
            var w = st.offsetWidth || 150, threshold = w * .22;
            var rawDx = arguments[0] ? arguments[0].clientX - sx : 0;
            if (rawDx < -threshold || velX < -.5) state.cur = Math.min(state.ids.length - 1, state.cur + 1);
            else if (rawDx > threshold || velX > .5) state.cur = Math.max(0, state.cur - 1);
            state.cards.forEach(function(c) { c.style.transition = ''; });
            app._applyStackLayout(state);
        }
        sx = 0; dragging = false;
        st.classList.remove('pressing');
    });
    st.addEventListener('click', function() {
        if (dragging || moved) return;
        app.openMediaViewer(state.ids, state.cur);
    });
    st.addEventListener('pointercancel', function() {
        sx = 0; dragging = false;
        st.classList.remove('pressing');
        state.cards.forEach(function(c) { c.style.transition = ''; });
        app._applyStackLayout(state);
    });
},

_initMediaStacks: function() {
    document.querySelectorAll('img[data-ms-image-id]').forEach(app._loadMsImage);
    document.querySelectorAll('[data-ms-stage]').forEach(function(stage) {
        if (stage._msInit) return;
        stage._msInit = true;
        var ids = [];
        try { ids = JSON.parse(stage.dataset.msIds || '[]'); } catch (_) {}
        var group = stage.closest('.ms-group');
        var list = group ? group.querySelector('[data-ms-list]') : null;
        var toggle = group ? group.querySelector('[data-ms-toggle]') : null;
        var cards = [];
        ids.forEach(function(id) {
            var card = document.createElement('div');
            card.className = 'ms-card';
            var img = document.createElement('img');
            img.setAttribute('data-ms-image-id', id);
            img.alt = '聊天照片';
            img.draggable = false;
            card.appendChild(img);
            stage.appendChild(card);
            cards.push(card);
            app._loadMsImage(img);
        });
        var state = { ids: ids, cards: cards, stage: stage, list: list, toggle: toggle, cur: 0 };
        app._applyStackLayout(state);
        app._bindStackGesture(state);
        if (toggle) toggle.onclick = function() {
            var expanded = group.dataset.expanded === '1';
            if (!expanded) {
                list.innerHTML = '';
                ids.forEach(function(id, i) {
                    var row = document.createElement('div'); row.className = 'ms-row';
                    var thumb = document.createElement('div'); thumb.className = 'ms-thumb';
                    var img = document.createElement('img');
                    img.setAttribute('data-ms-image-id', id); img.draggable = false;
                    thumb.appendChild(img); row.appendChild(thumb); list.appendChild(row);
                    app._loadMsImage(img);
                    thumb.onclick = function() { app.openMediaViewer(ids, i); };
                });
                list.hidden = false; stage.hidden = true; toggle.textContent = '收起';
                group.dataset.expanded = '1';
                requestAnimationFrame(function() {
                    requestAnimationFrame(function() {
                        [...list.children].forEach(function(row, i) {
                            row.style.transitionDelay = (i * 55) + 'ms';
                            row.classList.add('visible');
                        });
                    });
                });
            } else {
                list.classList.add('collapsing');
                setTimeout(function() {
                    list.hidden = true; stage.hidden = false; toggle.textContent = '展开';
                    group.dataset.expanded = '0'; list.classList.remove('collapsing'); list.innerHTML = '';
                }, 260);
            }
        };
    });
},

_ensureMediaViewer: function() {
    if (document.getElementById('ms-viewer')) return;
    var v = document.createElement('div');
    v.id = 'ms-viewer'; v.className = 'ms-viewer';
    v.innerHTML = '<div class="ms-viewer-stage" id="ms-viewer-stage"><div id="ms-viewer-track"></div></div>'
        + '<div class="ms-viewer-actions" id="ms-viewer-actions">'
        + '<button class="ms-viewer-btn" id="ms-save-btn">保存到手机</button>'
        + '<button class="ms-viewer-btn" id="ms-fav-btn">收藏</button></div>';
    document.body.appendChild(v);
    app._bindMsViewerGesture();
    document.getElementById('ms-save-btn').onclick = function() {
        var id = app._msViewerIds[app._msViewerIndex];
        if (!id) return;
        app.imageDB.get(id).then(function(data) {
            if (!data) { app._flash('照片暂时无法保存'); return; }
            var a = document.createElement('a');
            a.href = app._imgSrcOf(data); a.download = 'photo-' + id + '.jpg';
            document.body.appendChild(a); a.click(); a.remove();
            app._flash('已保存到手机');
        }).catch(function() { app._flash('照片暂时无法保存'); });
    };
    document.getElementById('ms-fav-btn').onclick = function() { app._flash('已收藏'); };
},

_renderMsViewer: function() {
    var track = document.getElementById('ms-viewer-track');
    if (!track) return;
    track.innerHTML = '';
    app._msViewerIds.forEach(function(id, i) {
        var wrap = document.createElement('div');
        wrap.className = 'ms-viewer-item';
        if (i === app._msViewerIndex) wrap.classList.add('current');
        else if (i === app._msViewerIndex - 1) wrap.classList.add('prev');
        else if (i === app._msViewerIndex + 1) wrap.classList.add('next');
        else wrap.classList.add('hidden');
        var box = document.createElement('div'); box.className = 'ms-viewer-media';
        var img = document.createElement('img'); img.alt = '聊天照片';
        img.setAttribute('data-ms-image-id', id);
        box.appendChild(img); wrap.appendChild(box); track.appendChild(wrap);
        app._loadMsImage(img);
    });
},

openMediaViewer: function(ids, index) {
    app._ensureMediaViewer();
    app._msViewerIds = (ids || []).slice();
    app._msViewerIndex = index || 0;
    app._renderMsViewer();
    document.getElementById('ms-viewer').classList.add('open');
},

_closeMsViewer: function() {
    var viewer = document.getElementById('ms-viewer');
    var stage = document.getElementById('ms-viewer-stage');
    if (stage) { stage.style.transition = ''; stage.style.transform = ''; stage.style.opacity = ''; }
    var actions = document.getElementById('ms-viewer-actions');
    if (actions) actions.classList.remove('show');
    if (viewer) viewer.classList.remove('open');
},

_bindMsViewerGesture: function() {
    var viewer = document.getElementById('ms-viewer');
    var stage = document.getElementById('ms-viewer-stage');
    var actions = document.getElementById('ms-viewer-actions');
    var vp = false, moved = false, vertical = false, suppressClick = false;
    var sx = 0, sy = 0, lastX = 0, lastY = 0, lastT = 0, velX = 0, velY = 0;

    stage.addEventListener('pointerdown', function(e) {
        vp = true; moved = false; vertical = false; suppressClick = false;
        sx = e.clientX; sy = e.clientY; lastX = sx; lastY = sy; lastT = e.timeStamp; velX = 0; velY = 0;
        stage.style.transition = 'none';
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener('pointermove', function(e) {
        if (!vp) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (!moved && Math.max(Math.abs(dx), Math.abs(dy)) > 8) { moved = true; suppressClick = true; vertical = Math.abs(dy) > Math.abs(dx); }
        if (!moved) return;
        e.preventDefault();
        var dt = e.timeStamp - lastT;
        if (vertical) {
            if (dt > 0) velY = .7 * ((e.clientY - lastY) / dt) + .3 * velY;
            lastY = e.clientY; lastT = e.timeStamp;
            var dragScale = Math.max(.82, 1 - Math.min(.18, dy / 600));
            stage.style.transform = 'translateY(' + dy + 'px) scale(' + dragScale + ')';
            stage.style.opacity = String(1 - Math.min(.45, dy / 300));
            return;
        }
        if (dt > 0) velX = .7 * ((e.clientX - lastX) / dt) + .3 * velX;
        lastX = e.clientX; lastT = e.timeStamp;
        var w = stage.offsetWidth || window.innerWidth;
        var items = [...stage.querySelectorAll('.ms-viewer-item')];
        items.forEach(function(it) { it.style.transition = 'none'; });
        var cur = items[app._msViewerIndex], prev = items[app._msViewerIndex - 1], next = items[app._msViewerIndex + 1];
        if (cur) cur.style.transform = 'translateX(' + dx + 'px) scale(' + (1 - Math.min(.05, Math.abs(dx) / w * .05)) + ')';
        if (prev) prev.style.transform = 'translateX(' + (-w + dx) + 'px) scale(.96)';
        if (next) next.style.transform = 'translateX(' + (w + dx) + 'px) scale(.96)';
    });
    stage.addEventListener('pointerup', function(e) {
        if (!vp) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        vp = false; stage.style.transition = '';
        if (!moved) return;
        if (vertical) {
            if (dy > 80 || (velY > .45 && dy > 60)) {
                actions.classList.remove('show');
                stage.classList.add('closing');
                stage.style.transform = 'translateY(' + Math.max(dy, 140) + 'px) scale(.7)';
                stage.style.opacity = '0';
                setTimeout(app._closeMsViewer, 300);
                return;
            }
            stage.style.transform = ''; stage.style.opacity = '';
            return;
        }
        var w = stage.offsetWidth || window.innerWidth, threshold = w * .22;
        if (dx < -threshold || velX < -.5) app._msViewerIndex = Math.min(app._msViewerIds.length - 1, app._msViewerIndex + 1);
        else if (dx > threshold || velX > .5) app._msViewerIndex = Math.max(0, app._msViewerIndex - 1);
        app._renderMsViewer();
        stage.style.transform = ''; stage.style.opacity = '';
    });
    stage.addEventListener('click', function() {
        if (suppressClick) { suppressClick = false; return; }
        actions.classList.toggle('show');
    });
    stage.addEventListener('pointercancel', function() {
        vp = false; stage.style.transition = ''; stage.style.transform = ''; stage.style.opacity = '';
    });
},

sendChatImages: function(images, userText) {
    var roleId = app.activeRoleId;
    var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
    if (!role || !images || !images.length) return;
    images = images.slice(0, 6);
    app.clearChatImageDraft();
    if (!app.chats[roleId]) app.chats[roleId] = [];

    var firstMsg = null, firstImageId = images[0].imageId;
    images.forEach(function(item, idx) {
        var msg = { sender: 'user', msgType: 'image', content: { imageId: item.imageId, text: idx === 0 ? (userText || '') : '' }, ts: Date.now() + idx };
        app.chats[roleId].push(msg);
        if (idx === 0) firstMsg = msg;
    });
    role.lastMsg = '[照片]'; role.lastTime = app.getClockStr(); role.lastChatTime = app._ceNow();
    app._ceRuntimeProcessPocketMessage(roleId, '（用户发送了一组照片，共 ' + images.length + ' 张）');
    app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();

    var status = document.getElementById('chat-reply-status');
    if (status) { status.style.opacity = '1'; resetReplyStatusText(); }
    app.showThinkingBubble();

    var fallbackText = '用户刚刚给你发来了 ' + images.length + ' 张照片，但你这边没有成功看清图片内容。请自然回应，并说明你没看清，不能假装看到具体内容，也不能同意换头像。';

    var _applyAvatarSwitch = function(replyText) {
      if (!firstMsg || !firstMsg.content.desc) return Promise.resolve(replyText);
      var userWantSwitch = /(换.{0,4}头像|做.{0,4}头像|当.{0,4}头像|设为.{0,4}头像|用.{0,6}头像|换成这个|换这个|换了吧|换上)/.test(userText || '');
      var hasMarker = /(^|\n)\s*\[换头像\]\s*($|\n)/m.test(replyText);
      var refuse = /(不换|别换|不想换|不愿意|再想想|不喜欢|不好看|不合适)/.test(replyText);
      var agreeWords = /(现在就换|就换这个|好[，,。\s]{0,10}换|同意[，,。\s]{0,10}换|听你的|听宝宝的|好嘞|好啊|换成这个|这就换|这就换上|换上了|换好了)/.test(replyText);
      var explicitAgree = agreeWords && !refuse;
      if (!hasMarker && !(userWantSwitch && explicitAgree)) return Promise.resolve(replyText);
      var cleanedText = replyText.replace(/(^|\n)\s*\[换头像\]\s*($|\n)/g, '\n').trim();
      var avatarDesc = firstMsg.content.desc.length > 300 ? firstMsg.content.desc.substring(0, 300) : firstMsg.content.desc;
      return app.imageDB.get(firstImageId).then(function(data) {
        var avatarId = 'img_avatar_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        return app.imageDB.save(avatarId, data).then(function() {
          app._ceWriteCharacter(roleId, function(c) { c.profile.avatar = avatarId; c.profile.avatarDesc = avatarDesc; });
          if (role) role.avatar = avatarId;
          app.caRenderProfile && app.caRenderProfile();
          app.renderPocketChatList && app.renderPocketChatList();
          app.updateChatHeaderAvatar && app.updateChatHeaderAvatar(role);
          app.renderChatMessages && app.renderChatMessages();
          if (app._flash) app._flash('头像已更新');
          return cleanedText;
        });
      }).catch(function() { return cleanedText; });
    };

    var visionTasks = images.map(function(item) {
      if (!item.dataUrl || !/^data:image\//i.test(item.dataUrl)) return Promise.resolve(null);
      return app.visionUnderstand(item.dataUrl, '请客观描述这张图：主体、场景、人物动作和表情、画面氛围、可能的情绪。不要编造看不清的细节。')
        .then(function(desc) { return desc || null; })
        .catch(function(e) { console.warn('[照片] 识图失败:', e); return null; });
    });

    Promise.all(visionTasks).then(function(descs) {
      var valid = descs.filter(Boolean);
      if (!valid.length) return app.fetchAI(fallbackText, role);
      firstMsg.content.desc = valid[0].length > 300 ? valid[0].substring(0, 300) : valid[0];
      app.saveAll();
      var joined = valid.map(function(d, i) { return '第' + (i + 1) + '张：' + d; }).join('\n');
      var prompt = '用户刚发来一组照片，共 ' + images.length + ' 张' + (userText ? '，并附上一句话：「' + userText + '」' : '') + '。各张图片内容（由视觉识别得到）：\n' + joined + '\n请结合你的性格、审美、你们的关系和当前聊天，像真的看到这组照片一样自然回应用户的话和这些照片，可以问照片里的内容；想回表情包就单独一行写 [表情包]档名（如 [表情包]开心）。关于换头像：只有当用户这句话里明确表达了想让你把这组照片设为头像的意愿时，你才按自己的性格和审美决定是否同意。如果你同意，必须在回复的最后一行单独写 [换头像] 这个标记——系统只认这个标记来真正更换头像，你只说“好/听你的/听宝宝的”是不会执行的；如果不同意就自然拒绝或商量，不要写标记。如果用户只是分享照片、没有提换头像，就不要主动换，也不要写标记。';
      return app.fetchAI(prompt, role);
    }).then(function(reply) {
      return reply ? String(reply) : app.fetchAI(fallbackText, role);
    }).then(function(reply) {
      app.removeThinkingBubble();
      return _applyAvatarSwitch(String(reply || '').trim());
    }).then(function(cleaned) {
      if (app._extractAIQuote) cleaned = app._extractAIQuote(cleaned, role);
      if (!cleaned || /请在设置中配置|请配置 API Key|网络波动中/.test(cleaned)) cleaned = '照片收到啦。刚刚我这边没能看清图片内容，你可以再跟我说说照片里是什么。';
      var parsed = app.parseAIResponse(cleaned, role);
      var hasCard = parsed.messages && parsed.messages.some(function(s) { return s.type !== 'text'; });
      if (hasCard) {
        app.dispatchSegments(parsed.messages, role);
        role.lastMsg = '回复了照片';
      } else {
        var parts = app.splitIntoShortMessages(cleaned);
        if (!parts.length) parts = [cleaned];
        parts.forEach(function(part) { app.sendMessageCore(roleId, 'text', { text: part }, 'ai'); });
        role.lastMsg = parts[0] || '回复了照片';
      }
      role.lastTime = app.getClockStr();
      app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();
    }).catch(function(err) {
      console.warn('[照片] 回复流程失败:', err);
      app.removeThinkingBubble();
      if (status) status.style.opacity = '0';
      app._flash('照片已发送，但回复失败；请检查网络后再发一条消息');
    }).finally(function() {
      app.removeThinkingBubble();
      var rs = document.getElementById('chat-reply-status'); if (rs) rs.style.opacity = '0';
      if (window.replyDotInterval) clearInterval(window.replyDotInterval);
    });
},

sendChatImage: function(imageId, dataUrl, userText) {
    var _applyAvatarSwitch = function(replyText) {
      if (!imageMsg.content.desc) return Promise.resolve(replyText);
      var userWantSwitch = /(换.{0,4}头像|做.{0,4}头像|当.{0,4}头像|设为.{0,4}头像|用.{0,6}头像|换成这个|换这个|换了吧|换上)/.test(userText || '');
      var hasMarker = /(^|\n)\s*\[换头像\]\s*($|\n)/m.test(replyText);
      var refuse = /(不换|别换|不想换|不愿意|再想想|不喜欢|不好看|不合适)/.test(replyText);
      var agreeWords = /(现在就换|就换这个|好[，,。\s]{0,10}换|同意[，,。\s]{0,10}换|听你的|听宝宝的|好嘞|好啊|换成这个|这就换|这就换上|换上了|换好了)/.test(replyText);
      var explicitAgree = agreeWords && !refuse;
      if (!hasMarker && !(userWantSwitch && explicitAgree)) return Promise.resolve(replyText); // avatarQuoteFix
      var cleanedText = replyText.replace(/(^|\n)\s*\[换头像\]\s*($|\n)/g, '\n').trim();
      var avatarDesc = imageMsg.content.desc.length > 300 ? imageMsg.content.desc.substring(0, 300) : imageMsg.content.desc;
      return app.imageDB.get(imageId).then(function(data) {
        var avatarId = 'img_avatar_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        return app.imageDB.save(avatarId, data).then(function() {
          app._ceWriteCharacter(roleId, function(c) { c.profile.avatar = avatarId; c.profile.avatarDesc = avatarDesc; });
          if (role) role.avatar = avatarId;
          app.caRenderProfile && app.caRenderProfile();
          app.renderPocketChatList && app.renderPocketChatList();
          app.updateChatHeaderAvatar && app.updateChatHeaderAvatar(role);
          app.renderChatMessages && app.renderChatMessages();
          if (app._flash) app._flash('头像已更新');
          return cleanedText; // avatarRefreshFix
        });
      }).catch(function() { return cleanedText; });
    };

    var roleId = app.activeRoleId;
    var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
    if (!role || !imageId) return;
    var imageMsg = { sender: 'user', msgType: 'image', content: { imageId: imageId, text: userText || '' }, ts: Date.now() };
    if (!app.chats[roleId]) app.chats[roleId] = [];
    app.chats[roleId].push(imageMsg);
    role.lastMsg = '[照片]'; role.lastTime = app.getClockStr(); role.lastChatTime = app._ceNow();
    app._ceRuntimeProcessPocketMessage(roleId, '（用户发送了一张照片）');
    app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();
    var status = document.getElementById('chat-reply-status');
    if (status) { status.style.opacity = '1'; resetReplyStatusText(); }
    app.showThinkingBubble();
    var fallbackText = '用户刚刚给你发来了一张照片，但你这边没有成功看清图片内容。请自然回应，并说明你没看清，不能假装看到具体内容，也不能同意换头像。'; // avatarSwitchFix
    var visionPromise = Promise.resolve(null);
    if (dataUrl && /^data:image\//i.test(dataUrl)) {
        // 先用视觉模型看懂图片生成描述，再把描述喂给主模型（主模型即使不支持视觉也能知道图里是什么）
        visionPromise = app.visionUnderstand(dataUrl, '请客观描述这张图：主体、场景、人物动作和表情、画面氛围、可能的情绪。不要编造看不清的细节。')
            .then(function(desc) {
                if (!desc) return null;
                imageMsg.content.desc = desc.length > 300 ? desc.substring(0, 300) : desc;
                app.saveAll();
                var prompt = '用户刚发来一张照片' + (userText ? '，并附上一句话：「' + userText + '」' : '') + '。图片内容（由视觉识别得到）：' + desc + '。请结合你的性格、审美、你们的关系和当前聊天，像真的看到照片一样自然回应用户的话和这张照片，可以问照片里的内容；想回表情包就单独一行写 [表情包]档名（如 [表情包]开心）。关于换头像：只有当用户这句话里明确表达了想让你把这张照片设为头像的意愿时，你才按自己的性格和审美决定是否同意。如果你同意，必须在回复的最后一行单独写 [换头像] 这个标记——系统只认这个标记来真正更换头像，你只说“好/听你的/听宝宝的”是不会执行的，等于没换；如果不同意就自然拒绝或商量，不要写标记。如果用户只是分享照片、没有提换头像，就不要主动换，也不要写标记。'; // imageTextBindPrompt
                return app.fetchAI(prompt, role);
            })
            .catch(function(e) { console.warn('[照片] 识图失败，回退为普通消息:', e); app._flash('识图失败：' + ((e && e.message) || '未知错误')); return null; });
    }
    visionPromise.then(function(reply) { return reply ? String(reply) : app.fetchAI(fallbackText, role); }).then(function(reply) {
        app.removeThinkingBubble();
        return _applyAvatarSwitch(String(reply || '').trim());
      }).then(function(cleaned) {
        if (app._extractAIQuote) cleaned = app._extractAIQuote(cleaned, role);
        if (!cleaned || /请在设置中配置|请配置 API Key|网络波动中/.test(cleaned)) cleaned = '照片收到啦。刚刚我这边没能看清图片内容，你可以再跟我说说照片里是什么。';
        // 先解析 [表情包] 等卡片标记，有非文本段就按分段发送
        var parsed = app.parseAIResponse(cleaned, role);
        var hasCard = parsed.messages && parsed.messages.some(function(s) { return s.type !== 'text'; });
        if (hasCard) {
            app.dispatchSegments(parsed.messages, role);
            role.lastMsg = '回复了照片'; role.lastTime = app.getClockStr();
            app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();
            return;
        }
        var parts = app.splitIntoShortMessages(cleaned);
        if (!parts.length) parts = [cleaned];
        parts.forEach(function(part) { app.sendMessageCore(roleId, 'text', { text: part }, 'ai'); });
        role.lastMsg = parts[0] || '回复了照片'; role.lastTime = app.getClockStr();
        app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();
    }).catch(function(err) {
        console.warn('[照片] 回复流程失败:', err);
        app.removeThinkingBubble();
        if (status) status.style.opacity = '0';
        app._flash('照片已发送，但回复失败；请检查网络后再发一条消息');
    }).finally(function() {
        app.removeThinkingBubble();
        var rs = document.getElementById('chat-reply-status'); if (rs) rs.style.opacity = '0';
        if (window.replyDotInterval) clearInterval(window.replyDotInterval);
    });
},

sendMessageCore: function(roleId, msgType, content, sender) {
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role) return;
    // 【链路B】用户消息应答：无条件执行，不读取“主动发消息”开关。
    // 该开关仅管控链路A（空闲定时器触发的角色主动问候），见 generateGreetingMessage。
    if (!app.chats[roleId]) app.chats[roleId] = [];
    content = app._attachPendingAIQuote(roleId, msgType, content, sender);
    var msg = {
        sender: sender || 'user',
        msgType: msgType,
        content: content,
        ts: Date.now()
    };
    app.chats[roleId].push(msg);
    if (msgType === 'text' && content.text && content.text.trim()) {
        role.lastMsg = content.text.trim();
    } else if (msgType === 'sticker') {
        role.lastMsg = '[表情包]';
    } else if (msgType === 'packet') {
        role.lastMsg = '[红包]' + (content.packetAmount || '') + '元';
    } else if (msgType === 'location') {
        role.lastMsg = '[地点]' + (content.locationName || '');
    } else if (msgType === 'music') {
        role.lastMsg = '[一起听歌]' + (content.songTitle || '');
    } else if (msgType === 'voice') {
        role.lastMsg = '[语音]';
    }
    role.lastTime = app.getClockStr();
    app.renderChatMessages();
    app.saveAll();
    app.renderPocketChatList();
    // 步骤四：AI 回复落盘后后台判断是否需要历史压缩（开关关/未达水位则直接退出，不阻塞）
    if (sender === 'ai' && app._ceMaybeCompressHistory) {
        try { app._ceMaybeCompressHistory(roleId); } catch (e) {}
    }
},

_finishChatVoiceStatus: function(roleId) {
    // 仅当当前页面仍在该角色聊天时，才清理这次语音合成状态。
    if (String(app.activeRoleId) !== String(roleId)) return;
    var status = document.getElementById('chat-reply-status');
    var label = document.getElementById('reply-status-text');
    var dots = document.getElementById('reply-dots');
    if (label && /正在准备语音|正在生成音频|语音合成失败/.test(label.innerText || '')) label.innerText = '';
    if (dots) dots.innerText = '';
    if (status) status.style.opacity = '0';
},

convertTextToVoice: function(roleId, text, originalTs) {
  var replyStatusEl2 = document.getElementById('chat-reply-status');
if (replyStatusEl2) {
    replyStatusEl2.style.opacity = '1';
    var statusText2 = document.getElementById('reply-status-text');
    if (statusText2) statusText2.innerText = '正在准备语音…';
}
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role) { app._finishChatVoiceStatus(roleId); return; }
    var voiceConfig = app._ceGetVoice(role);
    var voiceId = voiceConfig.voiceId || '';
    if (!voiceId) { app._finishChatVoiceStatus(roleId); return; }
    var groupId = localStorage.getItem('minimax_group_id') || '';
    var apiKey = localStorage.getItem('minimax_api_key') || '';
    if (!groupId || !apiKey) { app._finishChatVoiceStatus(roleId); return; }
    
    app.requestMiniMaxTTS({
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: localStorage.getItem('minimax_model') || 'speech-02-turbo',
            text: text,
                        voice_setting: {
    voice_id: voiceId,
    speed: 1.0,
    vol: 1.0,
    pitch: 0,
    emotion: 'calm'
},
            audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000 },
        })
    })
    .then(function(res) {
        if (res.ok) return res.json();
        throw new Error('语音合成失败');
    })
    .then(function(json) {
        if (json.base_resp && json.base_resp.status_code !== 0) throw new Error(json.base_resp.status_msg);
        var rawAudio2 = json.data && json.data.audio;
        if (!rawAudio2) { app._finishChatVoiceStatus(roleId); return; }
        var base64 = app._audioRawToBase64(rawAudio2);
        var duration = Math.ceil(text.length / 8) || 2;
        
        // 【关键改动：生成钥匙，把大货装进仓库】
        var audioId = 'audio_' + Date.now();
        app.audioDB.save(audioId, base64).then(function() {
            app._finishChatVoiceStatus(roleId);
            var msgs = app.chats[roleId] || [];
            var found = false;
            for (var i = msgs.length - 1; i >= 0; i--) {
                // 找到引发这次合成的那条文字消息
                if (msgs[i].ts === originalTs && msgs[i].sender === 'ai' && msgs[i].msgType === 'text') {
                    var textContent = msgs[i].content.text || '';
                    var voiceMsg = {
                        sender: 'ai',
                        msgType: 'voice',
                        // 注意这里只存了 audioId (短钥匙)，没存音频数据本身
                        content: { text: textContent, audioId: audioId, duration: duration + '"' }, 
                        ts: Date.now()
                    };
                    msgs.splice(i + 1, 0, voiceMsg);
                    msgs[i].content._convertedToVoice = true; // 给旧文字做个标记
                    app.chats[roleId] = msgs;
                    app.saveAll();
                    app.renderChatMessages();
                    found = true;
                    break;
                }
            }
            // 如果没找到原消息，就硬塞一条新的
            if (!found) {
                var voiceMsg2 = { sender: 'ai', msgType: 'voice', content: { text: text, audioId: audioId, duration: duration + '"' }, ts: Date.now() };
                app.chats[roleId].push(voiceMsg2);
                app.saveAll();
                app.renderChatMessages();
            }
        });
    })
        .catch(function(e) {
    console.warn('语音合成失败:', e);
    app.showModal('语音提示', '语音合成失败，错误信息：\n' + (e.message || JSON.stringify(e)), '确定');
    if (replyStatusEl2) {
        (function(){ var _t = document.getElementById('reply-status-text'); if (_t) { _t.innerText = '语音合成失败'; var _d = document.getElementById('reply-dots'); if (_d) _d.innerText = ''; } else { replyStatusEl2.innerText = '语音合成失败'; } })();
        setTimeout(function() { app._finishChatVoiceStatus(roleId); }, 1800);
    }
});
},


// 明确来电请求：只有用户当下要求“打给我”才立即来电；聊到电话、询问意愿或约定以后通话都不触发。
_isExplicitPhoneCallRequest: function(text) {
    var value = String(text || '').replace(/[，。！？!?,；;、\s]/g, '');
    if (!value) return false;
    if (/(?:明天|今晚|晚点|待会|之后|以后|改天|下次|回头)/.test(value)) return false;
    if (/(?:不|别|无需|不用|不要)(?:再|给我|跟你|和你)?(?:打电话|打个电话|打给我|来电)|不想.{0,5}打电话|别.{0,5}打电话/.test(value)) return false;
    if (/(?:这么想|想不想|愿不愿意|要不要|好不好|是不是|为什么|怎么不|喜欢).{0,8}(?:打电话|打给我|来电)/.test(value)) return false;
    return /(?:给我|向我).{0,4}(?:打电话|打个电话|来电话|来个电话|拨电话|拨打电话|来电)|(?:打电话|打个电话)给我|(?:^|你)(?:现在|立刻|马上)?打给我|(?:^|你)(?:现在|立刻|马上)?打过来|(?:现在|立刻|马上|赶紧|直接|那就)(?:给我)?(?:打电话|打个电话|打)|再打一个|给我来电|电话打过来/.test(value);
},

_requestImmediateIncomingCall: function(role) {
    if (!role || role.isSystem || role.id === 1) return false;
    if (app.phone && (app.phone.active || app.phone.pendingIncoming)) {
        app.showModal('电话正在处理中', '已经有一通电话在进行或等待接听啦。', '知道啦');
        return true;
    }
    var voice = app._ceGetVoice(role) || {};
    if (!voice.voiceId || !localStorage.getItem('minimax_group_id') || !localStorage.getItem('minimax_api_key')) {
        app.showModal('还不能打电话', '先给这个角色配置 Voice ID，并在设置里填写 MiniMax API Key 和 Group ID，配置好后再叫他打电话哦。', '知道啦');
        return true;
    }
    // 明确请求不检查主动电话开关、AI主动判断概率或日常冷却；只保留必要的通话互斥与语音配置检查。
    app._showProactiveIncomingCall(role, '你刚刚叫我打电话');
    return true;
},

sendMessage: function() {
    var input = $('chat-detail-input');
    var text = input.value.trim();
    var _imgDraft = (app._chatImageDraft || []).slice();
    if (_imgDraft.length) {
        app.clearChatImageDraft();
        input.value = '';
        app.sendChatImages(_imgDraft, text);
        return;
    }
    if (!text) return;
    window._lastSendTime = Date.now();
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    if (app._isPhotoRequest && app._isPhotoRequest(text) && app.getDrawCfg && app.getDrawCfg().key) {
        app._startPhotoFlowV2(role, text, input);
        return;
    }
    var explicitPhoneRequest = !app._featOn('pk_feat_ai_call_intent', true) && app._isExplicitPhoneCallRequest(text);
    if (!app.chats[role.id]) app.chats[role.id] = [];
    // 用独占一行的 --- 分隔符拆分多条消息气泡
    var segments = text.split(/\n\s*(?:---|—+|–+|===|\/\/\/)\s*\n/).map(function(s) { return s.trim(); }).filter(function(s) { return s.length > 0; });
    if (segments.length === 0) segments = [text];
    var _qd = (app._quoteDraft && String(app._quoteDraft.roleId) === String(role.id)) ? app._quoteDraft.quote : null;
    for (var segi = 0; segi < segments.length; segi++) {
        var _segContent = { text: segments[segi] };
        if (_qd && segi === 0) _segContent.quote = _qd;
        app.chats[role.id].push({ sender: 'user', msgType: 'text', content: _segContent, ts: app._ceNow() });
    }
    var _qNote = _qd ? app._quoteNote('user', _qd) : '';
    app.clearQuote();
    // 只有真正发送消息时才更新互动时间；打开聊天页面不会刷新闲置计时。
    role.lastChatTime = app._ceNow();
    // Pocket 仍然只保存聊天上下文；这里只提取高置信、用户明确陈述的少量事实进入 CE。
    app._ceRuntimeProcessPocketMessage(role.id, text);
    input.value = '';
    app.updateRightActionIcon();
    app.renderChatMessages();
    role.lastMsg = text;
    role.lastTime = app.getClockStr();
    if (explicitPhoneRequest) {
        // 轻微延后，让当前用户消息先完成渲染；不等待 AI 文字回复，也不受自主来电冷却限制。
        setTimeout(function() { app._requestImmediateIncomingCall(role); }, 250);
    }
    var replyStatus = document.getElementById('chat-reply-status');
    if (replyStatus) {
        replyStatus.style.opacity = '1'; resetReplyStatusText();
        if (window.replyDotInterval) clearInterval(window.replyDotInterval);
        var dotCount = 1;
        var dotSpan = document.getElementById('reply-dots');
        window.replyDotInterval = setInterval(function() {
            if (dotSpan && replyStatus.style.opacity === '1') {
                dotCount = (dotCount % 3) + 1;
                dotSpan.innerText = '.'.repeat(dotCount);
            }
        }, 500);
    }
    if (explicitPhoneRequest) {
        // 这是电话操作指令：保存并显示用户消息后直接发起来电，不再并行生成普通文字回复。
        if (replyStatus) replyStatus.style.opacity = '0';
        if (window.replyDotInterval) clearInterval(window.replyDotInterval);
        app.saveAll();
        app.renderPocketChatList();
        return;
    }
    app.showThinkingBubble();
    app.fetchAI(_qNote + text, role).then(function(reply) {
        app.removeThinkingBubble();

        // 请求失败不是角色台词：保留用户消息，只提示真实失败原因，避免把错误正文写进聊天记录。
        if (String(reply || '').indexOf('【AI请求失败】') === 0) {
            var replyStatusFail = document.getElementById('chat-reply-status');
            if (replyStatusFail) replyStatusFail.style.opacity = '0';
            if (window.replyDotInterval) clearInterval(window.replyDotInterval);
            var detail = String(reply).replace(/^【AI请求失败】\s*/, '');
            if (app._capsule) app._capsule('回复失败：' + detail, 'warn');
            app.saveAll();
            return;
        }

        app._pendingAIQuote = null;
        reply = app._extractAIQuote(reply, role);

        // 默认由当前聊天 AI 结合语境判断明确来电意图；不再用固定句式拦截用户消息。
        var _aiIncomingCallRequested = app._featOn('pk_feat_ai_call_intent', true) && /^\s*\[来电\]\s*$/.test(String(reply || ''));
        if (_aiIncomingCallRequested) {
            if (replyStatus) replyStatus.style.opacity = '0';
            if (window.replyDotInterval) clearInterval(window.replyDotInterval);
            app.saveAll();
            app.renderPocketChatList();
            setTimeout(function() { app._requestImmediateIncomingCall(role); }, 250);
            return;
        }

        // 识别 [邀约] 标签
        var _inviteMatch = reply.match(/\[邀约\]([^\n\r\[]*)/);
        var _inviteText = '';
        if (_inviteMatch) {
            _inviteText = (_inviteMatch[1] || '').trim().substring(0, 20) || '他约你见面';
            reply = reply.replace(/\[邀约\][^\n\r\[]*/g, '').trim();
            app._pendingInviteText = _inviteText;
        }
        var _showPendingInvite = function() {
            if (app._pendingInviteText) {
                setTimeout(function() {
                    app.showInviteCard(app._pendingInviteText);
                    app._pendingInviteText = null;
                }, 800);
            }
        };

        if (reply === '请在设置中配置 API Key ♡' || reply.includes('请配置 API Key') || reply.includes('请在设置中配置')) {
            var shortMessages = app.splitIntoShortMessages(reply);
            if (shortMessages.length > 0) {
                for (var si = 0; si < shortMessages.length; si++) {
                    app.sendMessageCore(role.id, 'text', { text: shortMessages[si] }, 'ai');
                }
                role.lastMsg = shortMessages[0];
                role.lastTime = app.getClockStr();
                app.renderChatMessages();
                app.saveAll();
            }
            var replyStatusDiv = document.getElementById('chat-reply-status');
            if (replyStatusDiv) replyStatusDiv.style.opacity = '0';
            if (window.replyDotInterval) clearInterval(window.replyDotInterval);
            _showPendingInvite();
            return;
        }
        var parsed = app.parseAIResponse(reply, role);
        var cleanReply = parsed.cleanReply;

        // 只要回复里出现了 [红包] 或 [位置]/[地点] 卡片段，就整条按分段发送：
        // 文本段发文字气泡、红包段发红包卡片、位置段发位置卡片，互不混用。
        // 有卡片时整条回复绝不出语音（语音和卡片禁止混用）。
        if (parsed.messages && parsed.messages.length > 0) {
            for (var mi = 0; mi < parsed.messages.length; mi++) {
                var mseg = parsed.messages[mi];
                if (mseg.type === 'packet') {
                    app.sendMessageCore(role.id, 'packet', { packetAmount: mseg.amount, packetNote: mseg.note, packetStatus: 'sent', packetId: 'pkt_' + Date.now() }, 'ai');
                    role.lastMsg = '[红包]' + mseg.amount + '元';
                } else if (mseg.type === 'location') {
                    app.sendMessageCore(role.id, 'location', { locationName: mseg.name, locationNote: mseg.note }, 'ai');
                    role.lastMsg = '[地点]' + mseg.name;
                } else if (mseg.type === 'music') {
                    var hit = app.matchLibrarySong(mseg.query);
                    if (hit) {
                        app.musicSetTogether(role.id);
                        app.musicPlayAt(hit.idx);
                        app.sendMessageCore(role.id, 'music', { songId: hit.song.id, songTitle: hit.song.title||'未命名', songArtist: hit.song.artist||'' }, 'ai');
                        role.lastMsg = '[一起听歌]' + (hit.song.title||'');
                    }
                } else if (mseg.type === 'sticker') {
                    if (app.stickerPool(mseg.query).length) {
                        app.sendAISticker(role, mseg.query);
                        role.lastMsg = '[表情包]';
                    }
                } else if (mseg.type === 'text' && mseg.text && mseg.text.trim()) {
                    var tmsgs = app.splitIntoShortMessages(mseg.text);
                    for (var tmi = 0; tmi < tmsgs.length; tmi++) {
                        app.sendMessageCore(role.id, 'text', { text: tmsgs[tmi] }, 'ai');
                    }
                    role.lastMsg = tmsgs[0] || role.lastMsg;
                }
            }
            role.lastTime = app.getClockStr();
            app.renderChatMessages();
            app.renderPocketChatList();
            app.saveAll();
            var replyStatusDivX = document.getElementById('chat-reply-status');
            if (replyStatusDivX) {
                replyStatusDivX.style.opacity = '0';
                if (window.replyDotInterval) clearInterval(window.replyDotInterval);
                var dotSpanX = document.getElementById('reply-dots');
                if (dotSpanX) dotSpanX.innerText = '';
            }
            _showPendingInvite();
            return;
        }

        var shortMessages = app.splitIntoShortMessages(cleanReply);
        if (shortMessages.length === 0 && !parsed.shouldSendPacket && !parsed.shouldSendLocation) {
            $('chat-detail-title').innerText = app._ceName(role);
            _showPendingInvite();
            return;
        }

var voiceConfig = app._ceGetVoice(role);
var voiceEnabled = voiceConfig.enabled === true;
var voiceFrequency = voiceConfig.frequency !== undefined ? voiceConfig.frequency : 50;
// 走到这里说明是纯文本（无卡片），可以正常按概率出语音
var shouldVoice = voiceEnabled && (Math.random() * 100 < voiceFrequency);

if (shouldVoice) {
    var voiceId = voiceConfig.voiceId || '';
    if (voiceId) {
        // 语音模式：直接调用润色 API 生成带标签的文本，然后转语音
        var replyStatusEl = document.getElementById('chat-reply-status');
        if (replyStatusEl) {
            replyStatusEl.style.opacity = '1';
            var statusText = document.getElementById('reply-status-text');
            if (statusText) statusText.innerText = '⏳ 正在生成语音...';
        }
        // 把用户的消息传给润色 API，直接生成带标签的回复
        var enrichPrompt = '你是语音情感标注助手。把文字标注成 MiniMax 2.8 支持的语音格式，让它听起来像真人在说话，不是播音员念稿。\n\n【可用标签】\n情绪类：(laughs) 笑声 (chuckle) 轻笑 (sighs) 叹气 (gasps) 倒吸气 (groans) 呻吟 (sniffs) 吸鼻子\n呼吸类：(breath) 换气 (inhale) 吸气 (exhale) 呼气 (pant) 喘气\n其他：(emm) 嗯 (clear-throat) 清嗓 (humming) 哼唱\n\n【停顿标签】\n<#0.3#> 短停\n<#0.6#> 中停\n<#1#> 长停\n\n【标注规则】\n1. 短句之间插 <#0.3#>，长句之间插 <#0.6#>，段落之间插 <#1#>\n2. 语气词要自然撒在合适位置，不要从头到尾一个不加\n3. 情绪到了就加，不用等"明显变化"\n4. 不要连续堆叠标签\n5. 直接输出标注后的文本，不要任何解释\n\n原文：' + cleanReply;
        var cfg = app.config;
        app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({
                model: cfg.model,
                messages: [{ role: 'system', content: '你是语音情感标注助手。' }, { role: 'user', content: enrichPrompt }]
            })
        })
        .then(function(res) { return res.json(); })
        .then(function(data) {
            var enriched = data.choices && data.choices[0] ? data.choices[0].message.content.trim() : '';
            if (enriched && enriched.length > 0) {
                app.convertTextToVoice(role.id, enriched, Date.now() + 1);
            } else {
                // 润色失败，用原文
                app.convertTextToVoice(role.id, cleanReply, Date.now() + 1);
            }
        })
        .catch(function() {
            // 润色失败，用原文
            app.convertTextToVoice(role.id, cleanReply, Date.now() + 1);
        });
        // 更新最后一条消息显示
        role.lastMsg = '[语音]';
        role.lastTime = app.getClockStr();
        app.saveAll();
        app.renderPocketChatList();
        // 关闭打字状态（在语音生成完成后关闭）
        _showPendingInvite();
        return;
    } else {
        shouldVoice = false;
    }
}

        // 文字模式（未触发语音，或 voiceId 为空）
        var delayBetween = 1200;
        var total = shortMessages.length;
        var currentIndex = 0;
        function setTypingStatus(isTyping) {
            var replyStatusEl = document.getElementById('chat-reply-status');
            if (replyStatusEl) {
                if (isTyping) {
                    replyStatusEl.style.opacity = '1'; resetReplyStatusText();
                    if (window.replyDotInterval) clearInterval(window.replyDotInterval);
                    var dotC = 1;
                    var dotS = document.getElementById('reply-dots');
                    window.replyDotInterval = setInterval(function() {
                        if (dotS && replyStatusEl.style.opacity === '1') {
                            dotC = (dotC % 3) + 1;
                            dotS.innerText = '.'.repeat(dotC);
                        }
                    }, 500);
                } else {
                    replyStatusEl.style.opacity = '0';
                    if (window.replyDotInterval) {
                        clearInterval(window.replyDotInterval);
                        window.replyDotInterval = null;
                    }
                    var dotS2 = document.getElementById('reply-dots');
                    if (dotS2) dotS2.innerText = '';
                }
            }
        }
        function showNextMessage() {
            if (currentIndex >= total) {
                setTypingStatus(false);
role.lastTime = app.getClockStr();
app.saveAll();
// 检查是否触发状态评估（首次 6 个来回建立基线，之后每 18 个来回评估一次）
if (role.id !== 1) {
    app._ceStateTrackMsg(role.id);
    if (app._ceShouldEvaluateState(role.id)) {
        app._ceEvaluateState(role.id);
    }
}
if (role.id !== 1) {
                    // 写信门槛：从上次收信次日 00:00 起数满 100 句（所有聊天类型都算，系统消息除外）
                    var eligibleCount = app.countLetterEligibleMessages(role.id);
                    var letterMinDays = app._ceGetBehaviorFrequency(role, 'proactiveLettersMinDays');
                    var letterHistoryForCooldown = Array.isArray(role.letters) ? role.letters : [];
                    // 新记录优先使用精确发送时间；旧角色仍回退到日期字段。
                    var lastLetterForCooldown = role.lastLetterAt || role.lastLetterDate || null;
                    if (!lastLetterForCooldown && letterHistoryForCooldown.length) {
                        var latestLetterTime = -1;
                        letterHistoryForCooldown.forEach(function(letter) {
                            var letterTime = letter && letter.date ? new Date(letter.date).getTime() : NaN;
                            if (isFinite(letterTime) && letterTime > latestLetterTime) { latestLetterTime = letterTime; lastLetterForCooldown = letter.date; }
                        });
                    }
                    var daysSinceLetter = app._ceDaysSinceDate(lastLetterForCooldown);
                    var letterCoolingReady = daysSinceLetter === null || daysSinceLetter >= letterMinDays;
                    app._letterEmotionLocks = app._letterEmotionLocks || {};
                    var letterLockKey = String(role.id);
                    // 保留 100 句门槛、情绪分数和概率；关闭来信、冷却未结束、已有待发送信或评分进行中时不重复评估。
                    if (eligibleCount >= 100 && app._ceGetBehaviorValue(role, 'proactiveLetters') && letterCoolingReady && !role.pendingLetterDate && !app._letterEmotionLocks[letterLockKey]) {
                        var msgs = app.chats[role.id] || [];
                        var recentHistory = msgs.filter(function(m) { return m.msgType !== 'system_event' && !app._isHistDebugBubble(m); }).slice(-14).map(function(m) {
                            var sender = (m.sender === 'user') ? 'user' : 'assistant';
                            var content = m.content ? (m.content.text || '') : '';
                            return { role: sender, content: content };
                        });
                        app._letterEmotionLocks[letterLockKey] = true;
                        app.getEmotionScore(recentHistory).then(function(score) {
                            // 评分返回时再次检查，避免等待期间用户关闭开关或已经生成待发送状态。
                            if (!app._ceGetBehaviorValue(role, 'proactiveLetters') || role.pendingLetterDate) return;
                            var probability = score >= 9 ? 0.5 : 0.2;
                            if (score >= 7 && Math.random() < probability) app.setPendingLetter(role.id);
                        }).catch(function(e) {
                            console.warn('来信情绪评估失败', e);
                        }).then(function() {
                            if (app._letterEmotionLocks) delete app._letterEmotionLocks[letterLockKey];
                        });
                    }
                }
                var stickerFile = app.getMatchingSticker(reply);
                if (stickerFile) {
                    setTimeout(function() {
                        app.sendMessageCore(role.id, 'sticker', { stickerFile: stickerFile }, 'ai');
                        app.renderChatMessages();
                        app.saveAll();
                    }, 300);
                }
                return;
            }
            var msgText = shortMessages[currentIndex];
            try {
                app.sendMessageCore(role.id, 'text', { text: msgText }, 'ai');
                if (currentIndex === 0) role.lastMsg = msgText;
                app.renderChatMessages();
                app.renderPocketChatList();
                app.saveAll();
            } catch (e) {
                console.warn('发送消息出错', e);
                // 即使出错也确保消息已入列并渲染，且"正在输入"气泡会消失
                try { app.renderChatMessages(); } catch (e2) { console.warn(e2); }
            }
            currentIndex++;
            if (currentIndex < total) {
                setTypingStatus(true);
                setTimeout(showNextMessage, delayBetween);
            } else {
                setTimeout(function() { setTypingStatus(false); }, delayBetween);
                _showPendingInvite();
            }
        }
        setTypingStatus(true);
        try {
            showNextMessage();
        } catch (e) {
            console.warn('显示回复出错', e);
            setTypingStatus(false);
        }
    }).catch(function(err) {
        console.error('AI回复链路异常', err);
        try { app.removeThinkingBubble(); } catch (e2) { console.warn(e2); }
        if (replyStatus) replyStatus.style.opacity = '0';
        if (window.replyDotInterval) clearInterval(window.replyDotInterval);
        var _errMsg = err && err.message ? err.message : '回复生成异常';
        if (app._capsule) app._capsule('回复失败：' + _errMsg, 'warn');
        app.saveAll();
    });
},


showLocationSend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role || role.id === 1) return;
    var html = '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div style="font-size:12px;color:var(--text-sub);">地点名称</div>' +
        '<input id="loc-name" placeholder="填写地点名称" style="width:100%;background:var(--bg-card);border:none;border-radius:10px;padding:12px;font-size:15px;color:var(--text-main);outline:none;">' +
        '<div style="font-size:12px;color:var(--text-sub);margin-top:4px;">想说的话（可选）</div>' +
        '<input id="loc-note" placeholder="填写与这个地点有关的记录" style="width:100%;background:var(--bg-card);border:none;border-radius:10px;padding:12px;font-size:14px;color:var(--text-main);outline:none;">' +
        '</div>';
    var mask = document.getElementById('p-modal-mask');
    document.getElementById('p-modal-title').innerText = '发送地点';
    document.getElementById('p-modal-body').innerHTML = html;
    document.getElementById('p-btn-cancel').style.display = 'block';
    var btn = document.getElementById('p-btn-confirm');
    btn.innerText = '发送'; btn.style.display = 'block';
    btn.onclick = function() {
        var name = document.getElementById('loc-name').value.trim();
        var note = document.getElementById('loc-note').value.trim() || '';
        if (!name) return;
        app.closeModal(mask);
        app.sendLocation(name, note);
    };
    app.openModal(mask);
},

sendLocation: function(name, note) {
    var roleId = app.activeRoleId;
    if (!roleId) return;
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role || role.id === 1) return;
    app.sendMessageCore(roleId, 'location', { locationName: name, locationNote: note || '' }, 'user');
    var contextMsg = '（我分享了地点：' + name + (note ? '，说：' + note : '') + '。结合上文聊天内容，用角色语气回应）';
    app.fetchAI(contextMsg, role).then(function(reply) {
        if (reply) {
            app.sendMessageCore(roleId, 'text', { text: reply }, 'ai');
        }
    });
},

showMusicSend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role || role.id === 1) return;
    // 曲库还没加载完就先加载，再打开弹窗
    if(app.music && (!app.music.songs||!app.music.songs.length) && app.musicEnsureLoaded && !app._musicLoading){
      app._musicLoading=true;
      app.musicEnsureLoaded().then(function(){app._musicLoading=false;app.showMusicSend();});
      return;
    }
    var songs = (app.music && app.music.songs) ? app.music.songs : [];
    var mask = document.getElementById('p-modal-mask');
    document.getElementById('p-modal-title').innerText = '一起听歌';
    if (!songs.length) {
        document.getElementById('p-modal-body').innerHTML = '<div style="text-align:center;color:var(--text-sub);font-size:13px;padding:18px 0;">曲库还没有歌，先去导入一首吧。</div>';
        document.getElementById('p-btn-cancel').style.display = 'block';
        document.getElementById('p-btn-confirm').style.display = 'none';
        app.openModal(mask);
        return;
    }
    var rows = songs.map(function(s, i){
        var cover = s._cu || s.coverUrl || '';
        var coverHtml = cover
            ? '<div style="width:40px;height:40px;border-radius:9px;background:url('+cover+') center/cover;flex:none;"></div>'
            : '<div style="width:40px;height:40px;border-radius:9px;flex:none;background:repeating-radial-gradient(circle at center,rgba(90,110,105,.14) 0 1px,rgba(255,255,255,.35) 2px 5px);"></div>';
        return '<div class="music-pick-row" data-pick="'+i+'" style="display:flex;align-items:center;gap:11px;padding:9px 8px;border-radius:12px;cursor:pointer;">'+coverHtml+
            '<div style="min-width:0;flex:1;"><div style="font-size:14px;color:var(--text-main);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(s.title||'未命名')+'</div>'+
            (s.artist?'<div style="font-size:11px;color:var(--text-sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(s.artist)+'</div>':'')+'</div></div>';
    }).join('');
    document.getElementById('p-modal-body').innerHTML = '<div style="max-height:50vh;overflow-y:auto;">'+rows+'</div>';
    document.getElementById('p-btn-cancel').style.display = 'block';
    document.getElementById('p-btn-confirm').style.display = 'none';
    app.openModal(mask);
    var box=document.getElementById('p-modal-body');
    box.querySelectorAll('.music-pick-row').forEach(function(r){
        r.onclick=function(){
            var idx=+r.getAttribute('data-pick');
            app.closeModal(mask);
            app.sendMusicTogether(idx);
        };
    });
},

// 我发起一起听歌：idx 是曲库下标
sendMusicTogether: function(songIdx) {
    var roleId = app.activeRoleId;
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role || role.id === 1) return;
    var songs = app.music.songs;
    var s = songs[songIdx];
    if (!s) return;
    // 设置一起听对象 + 播放这首歌
    app.musicSetTogether && app.musicSetTogether(roleId);
    app.musicPlayAt && app.musicPlayAt(songIdx);
    // 发卡片（我）
    app.sendMessageCore(roleId, 'music', { songId: s.id, songTitle: s.title||'未命名', songArtist: s.artist||'' }, 'user');
    // AI 回应
    var contextMsg = '（我邀请你一起听《'+(s.title||'这首歌')+'》。你们现在正在一起听，用角色语气自然回应，可以聊这首歌、跟着哼、分享感受。）';
    app.fetchAI(contextMsg, role).then(function(reply) {
        if (reply) app.sendMessageCore(roleId, 'text', { text: reply }, 'ai');
    });
},

// 在曲库里匹配歌曲：先按编号（1开始），再按歌名/歌手关键词模糊匹配
matchLibrarySong: function(query) {
    if (!app.music || !app.music.songs || !app.music.songs.length) return null;
    var songs = app.music.songs;
    query = (query || '').trim();
    // 纯数字：当编号（1 开始）
    if (/^\d+$/.test(query)) {
        var n = parseInt(query, 10);
        if (n >= 1 && n <= songs.length) return { idx: n-1, song: songs[n-1] };
    }
    if (!query) return { idx: 0, song: songs[0] };
    var q = query.toLowerCase();
    // 先精确包含歌名，再包含歌手，再任意包含
    var f = songs.find(function(s){return (s.title||'').toLowerCase()===q;});
    if(!f) f = songs.find(function(s){return (s.title||'').toLowerCase().indexOf(q)>=0;});
    if(!f) f = songs.find(function(s){return (s.artist||'').toLowerCase().indexOf(q)>=0;});
    if(!f) f = songs.find(function(s){return ((s.title||'')+' '+(s.artist||'')).toLowerCase().indexOf(q)>=0;});
    return f ? { idx: songs.indexOf(f), song: f } : null;
},

// 点卡片加入听歌
joinMusicFromCard: function(songId) {
    if (!app.music || !app.music.songs) return;
    var idx = app.music.songs.findIndex(function(s){return String(s.id)===String(songId);});
    if (idx < 0) { app._capsule('曲库里找不到这首歌，可能已被删除','warn'); return; }
    // 一起听对象 = 当前聊天角色
    app.musicSetTogether && app.musicSetTogether(app.activeRoleId);
    app.musicPlayAt && app.musicPlayAt(idx);
    app._capsule('已加入一起听歌','music');
},

    showPacketSend() {
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (!role || role.id === 1) return;
        var html = '<div style="display:flex;flex-direction:column;gap:12px;">' +
            '<div style="font-size:12px;color:var(--text-sub);">金额</div>' +
            '<input id="pkt-amount" type="number" placeholder="0.00" style="width:100%;background:var(--bg-card);border:none;border-radius:10px;padding:12px;font-size:18px;color:var(--text-main);outline:none;">' +
            '<div style="font-size:12px;color:var(--text-sub);margin-top:4px;">留言（可选）</div>' +
            '<input id="pkt-note" placeholder="填写红包留言" style="width:100%;background:var(--bg-card);border:none;border-radius:10px;padding:12px;font-size:14px;color:var(--text-main);outline:none;">' +
            '</div>';
        var mask = document.getElementById('p-modal-mask');
        document.getElementById('p-modal-title').innerText = '发红包';
        document.getElementById('p-modal-body').innerHTML = html;
        document.getElementById('p-btn-cancel').style.display = 'block';
        var btn = document.getElementById('p-btn-confirm');
        btn.innerText = '发送'; btn.style.display = 'block';
        btn.onclick = function() {
            var amount = document.getElementById('pkt-amount').value.trim();
            var note = document.getElementById('pkt-note').value.trim() || '恭喜发财';
            if (!amount || isNaN(parseFloat(amount))) return;
            app.closeModal(mask);
            app.sendPacket(amount, note);
        };
        app.openModal(mask);
    },

sendPacket: function(amount, note) {
    var roleId = app.activeRoleId;
    if (!roleId) return;
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role || role.id === 1) return;
    // 用户发红包也强制限制：金额 2 位小数、最大 999999.99；备注最多 10 个中文字符（20 个英文）
    var num = parseFloat(amount);
    if (isNaN(num) || num < 0) num = 0;
    if (num > 999999.99) num = 999999.99;
    amount = num.toFixed(2);
    // 备注按宽度截断：中文/全角算 1，英文/数字/半角算 0.5
    var noteText = note || '恭喜发财';
    var nw = 0;
    var noteOut = '';
    for (var ni = 0; ni < noteText.length; ni++) {
        var nc = noteText.charCodeAt(ni);
        var ncw = (nc >= 0x2E80 && nc <= 0x9FFF) || (nc >= 0xFF00 && nc <= 0xFFEF) ? 1 : 0.5;
        if (nw + ncw > 10) break;
        nw += ncw;
        noteOut += noteText.charAt(ni);
    }
    note = noteOut || '恭喜发财';
    app.sendMessageCore(roleId, 'packet', { packetAmount: amount, packetNote: note, packetStatus: 'sent' }, 'user');
    var historyMsgs = (app.chats[role.id] || []).filter(function(m) { return !m.sticker; }).slice(-6).map(function(m) {
        var roleType = (m.type === 'user' || m.sender === 'user') ? 'user' : 'assistant';
        var content = '';
        if (m.packet) {
            content = '[红包] ' + (m.packet.note || '转账') + ' ' + m.packet.amount + '元';
        } else if (m.location) {
            content = '[地点] ' + (m.location.name || '') + (m.location.note ? '（' + m.location.note + '）' : '');
        } else if (m.msgType === 'packet' && m.content && m.content.packetAmount) {
            content = '[红包] ' + (m.content.packetNote || '转账') + ' ' + m.content.packetAmount + '元';
        } else if (m.msgType === 'location' && m.content && m.content.locationName) {
            content = '[地点] ' + m.content.locationName + (m.content.locationNote ? '（' + m.content.locationNote + '）' : '');
        } else {
            content = m.text || (m.content && m.content.text) || '';
        }
        return { role: roleType, content: content };
    });
    var msgs = historyMsgs.concat([{ role: 'user', content: '（我刚给你发了' + amount + '元红包，留言：' + note + '。结合上文聊天内容，用角色语气回复，末尾加标签）' }]);
    var cfg = app.config;
    app.requestTextAPI(cfg, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: app._cePrompt(role) + '。收到红包时，用人设语气回复，结合聊天内容写备注。你必须先决定收下还是退回，然后让台词和动作严格一致：\n- 如果收下：台词必须是收下后该说的话（如感谢、开心、调侃、客气等），末尾加[ACCEPT]。绝不能说我不要、不用了、还给你等拒绝的话。\n- 如果退回：台词必须是拒绝的话（如我不要、不用了、还给你、心意领了等），末尾加[REJECT]。绝不能谢谢、太感谢了等收下的话。\n- 具体说什么由你按人设和聊天内容自由发挥，但台词方向必须和动作一致：收下就说收下的话，退回就说退回的话。\n- 退回后是否再给对方发一个红包，由你按人设和当时情境自行判断（有概率，不是每次退回都发）。\n- 如果决定退回后不再发红包：只加[REJECT]，台词里不要提发红包，也不要加[PACKET:...]。\n- 如果决定退回后又给对方发一个红包：台词里必须明确说出"我再给你发一个/这钱你拿着/我给你发个小的"等发红包的话，然后加[REJECT][PACKET:金额|备注]（金额和备注要和你台词里说的对应，备注结合聊天内容）。\n- 台词和动作必须完全对应：台词里说了再发红包才加[PACKET:...]，没说就绝不能加。绝不能出现"我退你了"却又默默发红包、台词里却不解释的情况。' }].concat(msgs) })
    }).then(function(r) { return r.json(); }).then(function(d) {
        var reply = d.choices[0].message.content || '';
        var userMsgs = app.chats[role.id] || [];
        for (var i = userMsgs.length - 1; i >= 0; i--) {
            if (userMsgs[i].msgType === 'packet' && userMsgs[i].sender === 'user' && userMsgs[i].content.packetStatus === 'sent') {
                if (reply.indexOf('[ACCEPT]') !== -1) {
                    userMsgs[i].content.packetStatus = 'accepted';
                } else if (reply.indexOf('[REJECT]') !== -1) {
                    userMsgs[i].content.packetStatus = 'rejected';
                }
                break;
            }
        }
        var pm = reply.match(/\[PACKET:([\d.]+)\|([^\]]+)\]/);
        if (pm) {
            // AI 回发红包也强制限制：金额 2 位小数、最大 999999.99；备注最多 10 个中文字符（20 个英文）
            var pnum = parseFloat(pm[1]);
            if (isNaN(pnum) || pnum < 0) pnum = 0;
            if (pnum > 999999.99) pnum = 999999.99;
            var pAmount = pnum.toFixed(2);
            var pNoteRaw = pm[2] || '';
            var pnw = 0;
            var pNoteOut = '';
            for (var pni = 0; pni < pNoteRaw.length; pni++) {
                var pnc = pNoteRaw.charCodeAt(pni);
                var pncw = (pnc >= 0x2E80 && pnc <= 0x9FFF) || (pnc >= 0xFF00 && pnc <= 0xFFEF) ? 1 : 0.5;
                if (pnw + pncw > 10) break;
                pnw += pncw;
                pNoteOut += pNoteRaw.charAt(pni);
            }
            app.sendMessageCore(roleId, 'packet', { packetAmount: pAmount, packetNote: pNoteOut, packetStatus: 'sent' }, 'ai');
        }
        reply = reply.replace(/\[ACCEPT\]|\[REJECT\]|\[PACKET:[^\]]+\]/g, '').trim();
        if (reply) {
            app.sendMessageCore(roleId, 'text', { text: reply }, 'ai');
        }
        app.renderChatMessages();
        app.saveAll();
        app.renderPocketChatList();
    });
},

handlePacketClick: function(packetId) {
        var card = document.getElementById('pkt-' + packetId);
        if (!card || card.classList.contains('settled') || card.classList.contains('locked')) return;
        card.classList.add('is-choosing');
    },

    settlePacket: function(packetId, statusText, actionType, event) {
    if (event) event.stopPropagation();
    var card = document.getElementById('pkt-' + packetId);
    var statusEl = document.getElementById('status-' + packetId);
    if (!card) return;
    card.classList.remove('is-choosing');
    setTimeout(function() {
        card.classList.add('settled');
        card.classList.add('locked');
        if (statusEl) statusEl.innerText = statusText;
        
        var msgs = app.chats[app.activeRoleId] || [];
        // 兼容新旧格式：新格式在 m.content.packetId，旧格式在 m.packet.id
        var msg = msgs.find(function(m) {
            if (m.packet && m.packet.id === packetId) return true;
            if (m.content && m.content.packetId === packetId) return true;
            return false;
        });
        if (msg) {
            var newStatus = actionType === '收下' ? 'accepted' : 'rejected';
            // 旧格式更新
            if (msg.packet) {
                msg.packet.status = newStatus;
            }
            // 新格式更新
            if (msg.content && msg.content.packetStatus !== undefined) {
                msg.content.packetStatus = newStatus;
            }
            app.saveAll();
            // 状态已落到原红包消息上，立即重绘卡片与结果胶囊；不新建任何消息。
            app.renderChatMessages();
            var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
            var amount = msg.packet ? msg.packet.amount : (msg.content ? msg.content.packetAmount : '');
            var note = msg.packet ? msg.packet.note : (msg.content ? msg.content.packetNote : '');
            var packetSender = (msg.sender === 'user' || msg.type === 'user') ? 'user' : 'ai';
            var actionText = actionType === '收下' ? '收下红包' : '退回红包';
            var reactPrompt;
            if (packetSender === 'ai') {
                reactPrompt = actionType === '收下'
                    ? '你是刚刚发出红包的人，对方（用户）收下了你发的红包。请自然回应对方收下这份心意，符合你的人设。不要感谢对方给你发红包，因为这次是你发给对方。'
                    : '你是刚刚发出红包的人，对方（用户）退回了你发的红包。请自然回应对方拒收，符合你的人设。不要说感谢对方发红包。';
            } else {
                reactPrompt = actionType === '收下'
                    ? '你是收到红包的人（角色），用户刚刚给你发了红包，你选择收下。请用角色口吻表达感谢、开心、调侃或客气，必须明确是感谢用户给你发红包。'
                    : '你是收到红包的人（角色），用户刚刚给你发了红包，你选择退回。请用角色口吻表达婉拒或解释，不能说感谢用户给你发红包或声称已经收下。';
            }
            var recentPacketContext = (app.chats[role.id] || []).filter(function(x) { return x !== msg; }).slice(-8).map(function(x) {
                var xc = x.content || {};
                var xt = xc.text || xc.packetNote && ('红包：' + xc.packetNote + ' ' + (xc.packetAmount || '') + '元') || xc.inviteText || x.text || '';
                return ((x.sender === 'user' || x.type === 'user') ? '用户：' : '角色：') + String(xt).slice(0, 300);
            }).filter(Boolean).join('\n');
            app.fetchAI('（红包交互已完成。红包发送方：' + (packetSender === 'user' ? '用户' : '角色') + '；动作：' + actionText + '；金额：' + amount + '元；备注：' + note + '。最近对话：\n' + recentPacketContext + '\n' + reactPrompt + '只回复交互后的自然台词，不要再次发送或假装收到同一个红包。）', role).then(function(reply) {
                if (reply) {
                    app.chats[role.id].push({ sender: 'ai', msgType: 'text', content: { text: reply }, ts: Date.now() });
                    role.lastMsg = reply; role.lastTime = app.getClockStr();
                    // 状态追踪：累计消息数，达到阈值触发评估
                    if (role.id !== 1) {
                        app._ceStateTrackMsg(role.id);
                        if (app._ceShouldEvaluateState(role.id)) {
                            app._ceEvaluateState(role.id);
                        }
                    }
                    app.renderChatMessages();
                    app.saveAll();
                }
            });
        }
    }, 150);
},

    getMatchingSticker(replyText) {
        for (var i = 0; i < STICKERS.length; i++) {
            for (var j = 0; j < STICKERS[i].keywords.length; j++) {
                if (replyText.indexOf(STICKERS[i].keywords[j]) !== -1) return STICKERS[i].file;
            }
        }
        return null;
    },

    // 固定的情绪档（角色发表情时只看档名；同档内再按一句话理解挑选）
    stickerCats: ['开心', '大笑', '无语', '撒娇', '生气', '委屈', '难过', '惊讶', '害怕', '害羞', '疑惑', '嘲讽', '晚安', '比心', '其他'],
    stickerUI: { cat: 'all', selecting: false, picked: {} },
    // 让识图模型给一张表情包归档并写一句理解。成功返回 {cat, desc}；识图失败会 reject
    stickerRecognize: function(durl) {
        var prompt = '这是聊天表情包。请判断它表达的情绪属于下面哪一档，并用一句话描述它（包含图里的文字、画面主体、想表达的意思，30 字以内）。\n档：' + app.stickerCats.join('、') + '\n只返回 JSON：{"cat":"档名","desc":"描述"}。档名必须是上面列出的之一，拿不准就选“其他”。';
        return app.visionUnderstand(durl, prompt).then(function(txt) {
            txt = String(txt || '');
            var cat = '其他', desc = '';
            var mm = txt.match(/\{[\s\S]*\}/);
            if (mm) {
                try {
                    var o = JSON.parse(mm[0]);
                    desc = String(o.desc || '').trim();
                    var c = String(o.cat || '').trim();
                    cat = app.stickerCats.indexOf(c) !== -1 ? c : '其他';
                } catch (e) {}
            }
            if (!desc) desc = txt.trim().substring(0, 40);
            if (!desc) throw new Error('识图没有返回内容');
            return { cat: cat, desc: desc };
        });
    },
    getStickerMeta: function() {
        try { return JSON.parse(localStorage.getItem('pk_stickers') || '[]'); } catch(e) { return []; }
    },
    saveStickerMeta: function(arr) {
        localStorage.setItem('pk_stickers', JSON.stringify(arr || []));
    },
    // 按分段结果发送（文本/表情包/音乐），供发图、发表情包等回复路径复用
    dispatchSegments: function(segments, role) {
        segments.forEach(function(seg) {
            if (seg.type === 'sticker') {
                app.sendAISticker(role, seg.query);
            } else if (seg.type === 'music') {
                var hit = app.matchLibrarySong(seg.query);
                if (hit) { app.musicSetTogether(role.id); app.musicPlayAt(hit.idx); app.sendMessageCore(role.id, 'music', { songId: hit.song.id, songTitle: hit.song.title || '未命名', songArtist: hit.song.artist || '' }, 'ai'); }
            } else if (seg.type === 'text' && seg.text) {
                app.splitIntoShortMessages(seg.text).forEach(function(t) { app.sendMessageCore(role.id, 'text', { text: t }, 'ai'); });
            }
        });
    },
    // 角色写的 [表情包]档名 → 候选池（按档取；兼容旧的数字编号；档名对不上时退回按描述模糊匹配）
    stickerPool: function(query) {
        var metas = app.getStickerMeta();
        var q = String(query || '').trim().replace(/[#\s.。:：编号第个]/g, '');
        if (!q || !metas.length) return [];
        var num = parseInt(q, 10);
        if (!isNaN(num) && String(num) === q) return (num >= 1 && num <= metas.length) ? [metas[num - 1]] : [];
        var cat = app.stickerCats.indexOf(q) !== -1 ? q : '';
        if (!cat) {
            for (var i = 0; i < app.stickerCats.length; i++) {
                var c = app.stickerCats[i];
                if (q.indexOf(c) !== -1 || c.indexOf(q) !== -1) { cat = c; break; }
            }
        }
        if (cat) {
            var pool = metas.filter(function(m) { return m.cat === cat; });
            if (pool.length) return pool;
        }
        return metas.filter(function(m) { var d = m.meaning || ''; return d && (d.indexOf(q) !== -1 || q.indexOf(d) !== -1); });
    },
    // 从候选池里挑一张：避开最近发过的；候选多于 2 张时，让主模型只看文字描述 + 最近几句聊天来挑，失败就随机
    chooseSticker: function(pool, role) {
        var recent = {};
        (app.chats[role.id] || []).slice(-30).forEach(function(m) {
            if (m.msgType === 'sticker' && m.content && m.content.stickerId) recent[m.content.stickerId] = true;
        });
        var fresh = pool.filter(function(m) { return !recent[m.id]; });
        if (!fresh.length) fresh = pool;
        var random = function(arr) { return arr[Math.floor(Math.random() * arr.length)]; };
        var cfg = app.config;
        if (fresh.length <= 2 || !cfg || !cfg.key || !cfg.url) return Promise.resolve(random(fresh));
        var cands = fresh.length > 25 ? fresh.slice().sort(function() { return Math.random() - 0.5; }).slice(0, 25) : fresh;
        var ctx = app.getCleanedHistory(role, 6, query).map(function(h) { return (h.role === 'user' ? '用户' : '角色') + '：' + h.content; }).join('\n');
        var list = cands.map(function(m, i) { return (i + 1) + '.' + (m.meaning || '表情包'); }).join('\n');
        return app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, temperature: 0.3, messages: [
                { role: 'system', content: '你在替一个角色挑要发的表情包。根据最近的聊天和角色此刻想表达的情绪，从候选里选最贴切的一个，只回复编号数字。' },
                { role: 'user', content: '最近聊天：\n' + ctx + '\n\n候选：\n' + list }
            ] })
        }).then(function(r) { return r.json(); }).then(function(d) {
            var t = (d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
            var n = parseInt((String(t).match(/\d+/) || [])[0], 10);
            return (n >= 1 && n <= cands.length) ? cands[n - 1] : random(cands);
        }).catch(function() { return random(cands); });
    },
    // 角色发一个表情包到聊天里
    sendAISticker: function(role, query) {
        var pool = app.stickerPool(query);
        if (!pool.length) return Promise.resolve(null);
        return app.chooseSticker(pool, role).then(function(sm) {
            if (!sm) return null;
            return app.imageDB.get(sm.id).then(function(durl) {
                if (!durl) return null;
                app.sendMessageCore(role.id, 'sticker', { stickerId: sm.id, stickerFile: durl }, 'ai');
                app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();
                return sm;
            });
        });
    },
    // 表情包清单摘要（编号+含义，省 token），告诉 AI 可发表情包
    getStickerSummary: function() {
        // 只列有表情包的档名（顺序固定，利于缓存），角色写 [表情包]档名，程序再到档里挑
        var cats = app.stickerCats.filter(function(c) {
            return app.getStickerMeta().some(function(m) { return m.cat === c; });
        });
        if (!cats.length) return '';
        return '【表情包】\n' +
            '想表达情绪、气氛合适时，可以发表情包：单独一行写 [表情包]档名。\n' +
            '可用档：' + cats.join('、') + '\n' +
            '挑最贴合当下情绪的档，自然就好，一次最多一个，发出后不要再用文字解释。';
    },
    readFileDataUrl: function(file) {
        return new Promise(function(resolve, reject) {
            var r = new FileReader();
            r.onload = function() { resolve(r.result); };
            r.onerror = reject;
            r.readAsDataURL(file);
        });
    },
    // 批量导入表情包，并用视觉模型自动识别每张的含义
    importStickers: function() {
        var inp = document.getElementById('sticker-file');
        // 放到 body 下，这样在“表情”管理页里也能直接弹出选图
        if (inp.parentNode !== document.body) document.body.appendChild(inp);
        inp.onchange = function(e) {
            var files = [].slice.call(e.target.files);
            if (!files.length) return;
            app._capsule('正在导入 ' + files.length + ' 个表情包…', 'info');
            var metas = app.getStickerMeta();
            var n = 0, failed = 0, failMsg = '';
            var chain = Promise.resolve();
            files.forEach(function(f) {
                chain = chain.then(function() {
                    return app.readFileDataUrl(f).then(function(durl) {
                        var id = 'stk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
                        return app.imageDB.init().then(function() { return app.imageDB.save(id, durl); }).then(function() {
                            return app.stickerRecognize(durl)
                                .then(function(r) { metas.push({ id: id, cat: r.cat, meaning: r.desc, addedAt: Date.now() }); n++; })
                                .catch(function(err) { failed++; failMsg = (err && err.message) || '未知错误'; metas.push({ id: id, cat: '', meaning: '', addedAt: Date.now() }); n++; });
                        });
                    }).catch(function(err) { console.warn('表情包导入失败', err); });
                });
            });
            chain.then(function() {
                app.saveStickerMeta(metas);
                app.renderStickerBar();
                if (app.currentView === 'sticker-manage') app.renderStickerManage();
                app._capsule('已导入 ' + n + ' 个表情包', 'success');
                if (failed) app.showModal('提示', failed + ' 个表情包识图失败，还没有归档。原因：' + failMsg + '\n识图配置好后，在“表情”页点“重新识别未分档”即可补上。', '知道了');
            });
            inp.value = '';
        };
        inp.click();
    },
    // 把还没归档（识图失败/没配置时留下的）且没被你手动改过的表情包重新识别一遍
    reRecognizeStickers: function() {
        var metas = app.getStickerMeta();
        var todo = metas.filter(function(m) { return !m.cat && !m.edited; });
        if (!todo.length) { app._capsule('没有需要重新识别的表情包', 'info'); return; }
        app._capsule('正在识别 ' + todo.length + ' 个表情包…', 'info');
        var ok = 0, failed = 0, failMsg = '';
        var chain = Promise.resolve();
        todo.forEach(function(m) {
            chain = chain.then(function() {
                return app.imageDB.get(m.id).then(function(durl) {
                    if (!durl) throw new Error('图片读取不到');
                    return app.stickerRecognize(durl);
                }).then(function(r) { m.cat = r.cat; m.meaning = r.desc; ok++; })
                  .catch(function(err) { failed++; failMsg = (err && err.message) || '未知错误'; });
            });
        });
        chain.then(function() {
            app.saveStickerMeta(metas);
            app.renderStickerBar();
            if (app.currentView === 'sticker-manage') app.renderStickerManage();
            if (failed) app.showModal('提示', '成功 ' + ok + ' 个，失败 ' + failed + ' 个。' + (failMsg ? '原因：' + failMsg : ''), '知道了');
            else app._capsule('已识别 ' + ok + ' 个表情包', 'success');
        });
    },

    openStickerManage: function() {
        app.stickerUI = { cat: 'all', selecting: false, picked: {} };
        app.navigateTo('sticker-manage-view');
    },
    stickerManageBack: function() {
        app.stickerUI.selecting = false; app.stickerUI.picked = {};
        app.stickerCloseDetail();
        app.navigateTo('pocket');
        setTimeout(function() { app.pocketSwitchTab('me'); }, 160);
    },
    _stickerUpdate: function(id, fn) {
        var metas = app.getStickerMeta();
        var m = metas.find(function(x) { return x.id === id; });
        if (!m) return null;
        fn(m);
        app.saveStickerMeta(metas);
        return m;
    },
    renderStickerManage: function() {
        var ui = app.stickerUI, metas = app.getStickerMeta();
        var catsEl = document.getElementById('sm-cats'), toolsEl = document.getElementById('sm-tools');
        var gridEl = document.getElementById('sm-grid'), bar = document.getElementById('sm-batchbar');
        if (!catsEl || !toolsEl || !gridEl || !bar) return;
        var none = metas.filter(function(m) { return !m.cat; }).length;
        var chip = function(key, label, n) {
            var on = ui.cat === key;
            return '<div onclick="app.stickerFilter(\'' + key + '\')" style="flex-shrink:0;padding:6px 12px;border-radius:8px;font-size:13px;cursor:pointer;border:1px solid var(--border-light);background:' + (on ? 'var(--accent-color)' : 'var(--bg-card)') + ';color:' + (on ? '#fff' : 'var(--text-main)') + ';">' + label + ' ' + n + '</div>';
        };
        var h = chip('all', '全部', metas.length);
        app.stickerCats.forEach(function(c) {
            var n = metas.filter(function(m) { return m.cat === c; }).length;
            if (n || ui.cat === c) h += chip(c, c, n);
        });
        if (none) h += chip('_none', '未分档', none);
        catsEl.innerHTML = h;
        var list = metas.filter(function(m) { return ui.cat === 'all' ? true : (ui.cat === '_none' ? !m.cat : m.cat === ui.cat); });
        toolsEl.innerHTML = '<span style="flex:1;">' + list.length + ' 张</span>' +
            (none ? '<span onclick="app.reRecognizeStickers()" style="cursor:pointer;color:var(--text-main);margin-right:14px;">重新识别未分档 (' + none + ')</span>' : '') +
            '<span onclick="app.stickerToggleSelect()" style="cursor:pointer;color:var(--text-main);">' + (ui.selecting ? '取消多选' : '多选') + '</span>';
        if (!list.length) {
            gridEl.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text-sub);font-size:13px;padding:40px 0;">' + (metas.length ? '这一档还没有表情包' : '还没有表情包，点右上角“导入”') + '</div>';
        } else {
            gridEl.innerHTML = list.map(function(m) {
                var picked = ui.picked[m.id];
                return '<div onclick="app.stickerTap(\'' + m.id + '\')" style="position:relative;aspect-ratio:1/1;border-radius:12px;overflow:hidden;background:var(--bg-card);cursor:pointer;' + (picked ? 'outline:2px solid var(--accent-color);' : '') + '">' +
                    '<img data-smid="' + m.id + '" style="width:100%;height:100%;object-fit:cover;" onerror="this.style.display=\'none\'">' +
                    (m.cat ? '<div style="position:absolute;left:4px;bottom:4px;padding:1px 6px;border-radius:8px;font-size:10px;background:rgba(0,0,0,.45);color:#fff;">' + esc(m.cat) + '</div>' : '') +
                    (ui.selecting ? '<div style="position:absolute;right:5px;top:5px;width:20px;height:20px;border-radius:50%;border:1.5px solid #fff;background:' + (picked ? 'var(--accent-color)' : 'rgba(0,0,0,.25)') + ';color:#fff;font-size:12px;display:flex;align-items:center;justify-content:center;">' + (picked ? '<svg class="ui-icon ui-icon--compact" aria-hidden="true"><use href="#ui-check"></use></svg>' : '') + '</div>' : '') +
                    '</div>';
            }).join('');
            list.forEach(function(m) {
                app.imageDB.get(m.id).then(function(durl) {
                    var img = gridEl.querySelector('img[data-smid="' + m.id + '"]');
                    if (img && durl) img.src = durl;
                }).catch(function() {});
            });
        }
        bar.style.display = ui.selecting ? 'flex' : 'none';
        var pc = document.getElementById('sm-pickcount');
        if (pc) pc.innerText = '已选 ' + Object.keys(ui.picked).length;
    },
    stickerFilter: function(key) { app.stickerUI.cat = key; app.renderStickerManage(); },
    stickerToggleSelect: function() {
        app.stickerUI.selecting = !app.stickerUI.selecting;
        app.stickerUI.picked = {};
        app.renderStickerManage();
    },
    stickerTap: function(id) {
        var ui = app.stickerUI;
        if (ui.selecting) {
            if (ui.picked[id]) delete ui.picked[id]; else ui.picked[id] = true;
            app.renderStickerManage();
        } else {
            app.stickerOpenDetail(id);
        }
    },
    _smSheet: function(html) {
        var el = document.getElementById('sm-detail');
        if (!el) return null;
        el.innerHTML = '<div onclick="event.stopPropagation()" style="position:absolute;left:0;right:0;bottom:0;max-height:88%;overflow-y:auto;background:var(--bg-container);border-radius:20px 20px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));">' + html + '</div>';
        el.onclick = function() { app.stickerCloseDetail(); };
        el.style.display = 'block';
        return el;
    },
    stickerCloseDetail: function() {
        var el = document.getElementById('sm-detail');
        if (el) { el.style.display = 'none'; el.innerHTML = ''; }
    },
    stickerOpenDetail: function(id) {
        var m = app.getStickerMeta().find(function(x) { return x.id === id; });
        if (!m) return;
        var btn = 'padding:9px 14px;border-radius:10px;border:1px solid var(--border-light);background:var(--bg-card);color:var(--text-main);font-size:13px;cursor:pointer;';
        var chips = app.stickerCats.map(function(c) {
            var on = m.cat === c;
            return '<span onclick="app.stickerSetCat(\'' + id + '\',\'' + c + '\')" style="padding:6px 12px;border-radius:8px;font-size:13px;cursor:pointer;border:1px solid var(--border-light);background:' + (on ? 'var(--accent-color)' : 'var(--bg-card)') + ';color:' + (on ? '#fff' : 'var(--text-main)') + ';">' + c + '</span>';
        }).join('');
        var state = m.edited ? '你手动改过，自动重新识别不会覆盖' : (m.cat ? 'AI 识别的结果，可以直接改' : '还没有识别，点下面“重新识别这一张”');
        var el = app._smSheet(
            '<div style="text-align:center;"><img id="sm-detail-img" style="max-width:100%;max-height:34vh;object-fit:contain;border-radius:12px;"></div>' +
            '<div style="font-size:12px;color:var(--text-sub);margin:14px 0 8px;">归在哪一档（' + state + '）</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;">' + chips + '</div>' +
            '<div style="font-size:12px;color:var(--text-sub);margin:14px 0 8px;">AI 对它的理解（角色挑表情时就看这句）</div>' +
            '<textarea id="sm-desc" maxlength="60" style="width:100%;box-sizing:border-box;height:64px;resize:none;border:1px solid var(--border-light);border-radius:10px;background:var(--bg-card);color:var(--text-main);padding:10px;font-size:14px;">' + esc(m.meaning || '') + '</textarea>' +
            '<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;">' +
            '<button onclick="app.stickerSaveDesc(\'' + id + '\')" style="' + btn + '">保存理解</button>' +
            '<button onclick="app.stickerReRecognizeOne(\'' + id + '\')" style="' + btn + '">重新识别这一张</button>' +
            '<button onclick="app.stickerDeleteOne(\'' + id + '\')" style="' + btn + 'color:#d9534f;">删除</button>' +
            '<button onclick="app.stickerCloseDetail()" style="' + btn + '">关闭</button></div>');
        if (el) app.imageDB.get(id).then(function(durl) {
            var img = document.getElementById('sm-detail-img');
            if (img && durl) img.src = durl;
        }).catch(function() {});
    },
    stickerSetCat: function(id, cat) {
        app._stickerUpdate(id, function(m) { m.cat = cat; m.edited = true; });
        app.renderStickerManage(); app.renderStickerBar();
        app.stickerOpenDetail(id);
    },
    stickerSaveDesc: function(id) {
        var ta = document.getElementById('sm-desc');
        var v = ta ? ta.value.trim() : '';
        app._stickerUpdate(id, function(m) { m.meaning = v; m.edited = true; });
        app.renderStickerManage();
        app._flash('已保存');
    },
    stickerReRecognizeOne: function(id) {
        app._flash('识别中…');
        app.imageDB.get(id).then(function(durl) {
            if (!durl) throw new Error('图片读取不到');
            return app.stickerRecognize(durl);
        }).then(function(r) {
            app._stickerUpdate(id, function(m) { m.cat = r.cat; m.meaning = r.desc; m.edited = false; });
            app.renderStickerManage(); app.renderStickerBar();
            app.stickerOpenDetail(id);
        }).catch(function(err) {
            app.showModal('识别失败', (err && err.message) || '未知错误', '知道了');
        });
    },
    stickerDelete: function(ids) {
        var metas = app.getStickerMeta().filter(function(m) { return ids.indexOf(m.id) === -1; });
        app.saveStickerMeta(metas);
        ids.forEach(function(id) { Promise.resolve(app.imageDB.remove(id)).catch(function() {}); });
        app.stickerUI.picked = {};
        app.stickerCloseDetail();
        app.renderStickerManage(); app.renderStickerBar();
        app._flash('已删除 ' + ids.length + ' 个');
    },
    stickerDeleteOne: function(id) {
        app.showModal('删除表情', '确定删除这个表情包吗？图片会一起删除。', '删除', function() { app.stickerDelete([id]); });
    },
    stickerBatchDelete: function() {
        var ids = Object.keys(app.stickerUI.picked);
        if (!ids.length) { app._flash('先选几个'); return; }
        app.showModal('删除表情', '确定删除选中的 ' + ids.length + ' 个表情包吗？图片会一起删除。', '删除', function() { app.stickerDelete(ids); });
    },
    stickerBatchMove: function() {
        if (!Object.keys(app.stickerUI.picked).length) { app._flash('先选几个'); return; }
        var chips = app.stickerCats.map(function(c) {
            return '<span onclick="app.stickerBatchApplyCat(\'' + c + '\')" style="padding:6px 12px;border-radius:8px;font-size:13px;cursor:pointer;border:1px solid var(--border-light);background:var(--bg-card);color:var(--text-main);">' + c + '</span>';
        }).join('');
        app._smSheet('<div style="font-size:14px;color:var(--text-main);margin-bottom:12px;">把选中的移到哪一档</div><div style="display:flex;flex-wrap:wrap;gap:8px;">' + chips + '</div>');
    },
    stickerBatchApplyCat: function(cat) {
        var ids = Object.keys(app.stickerUI.picked);
        var metas = app.getStickerMeta();
        metas.forEach(function(m) { if (ids.indexOf(m.id) !== -1) { m.cat = cat; m.edited = true; } });
        app.saveStickerMeta(metas);
        app.stickerUI.picked = {}; app.stickerUI.selecting = false;
        app.stickerCloseDetail();
        app.renderStickerManage(); app.renderStickerBar();
        app._flash('已移到“' + cat + '”');
    },
    // 动态渲染表情包栏（第一个是导入按钮）
    renderStickerBar: function() {
        var list = document.getElementById('pocket-sticker-list');
        if (!list) return;
        var metas = app.getStickerMeta();
        var h = '<button type="button" onclick="app.importStickers()" aria-label="导入表情包" style="flex-shrink:0;width:60px;height:60px;border-radius:12px;border:1.5px dashed var(--border-light);background:var(--bg-card);color:var(--text-sub);cursor:pointer;display:flex;align-items:center;justify-content:center;"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>';
        if (metas.some(function(m) { return !m.cat; })) {
            h += '<button type="button" onclick="app.reRecognizeStickers()" aria-label="重新识别表情包" style="flex-shrink:0;width:60px;height:60px;border-radius:12px;border:1.5px dashed var(--border-light);background:var(--bg-card);color:var(--text-sub);cursor:pointer;font-size:11px;line-height:1.3;">重识别</button>';
        }
        h += metas.map(function(m) {
            return '<div onclick="app.sendStickerById(\'' + m.id + '\')" style="flex-shrink:0;width:60px;height:60px;border-radius:12px;overflow:hidden;cursor:pointer;background:var(--bg-card);" title="' + esc(m.meaning) + '"><img data-sticker="' + m.id + '" style="width:100%;height:100%;object-fit:cover;" onerror="this.style.display=\'none\'"></div>';
        }).join('');
        list.innerHTML = h;
        metas.forEach(function(m) {
            app.imageDB.get(m.id).then(function(durl) {
                var img = list.querySelector('img[data-sticker="' + m.id + '"]');
                if (img && durl) img.src = durl;
            }).catch(function() {});
        });
    },
    // 点表情包发送（按库 id）
    sendStickerById: function(id) {
        var roleId = app.activeRoleId;
        if (!roleId) return;
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        var meta = app.getStickerMeta().find(function(m) { return m.id === id; });
        app.imageDB.get(id).then(function(durl) {
            if (!durl) { app._capsule('这个表情包找不到了', 'warn'); return; }
            app.sendMessageCore(roleId, 'sticker', { stickerId: id, stickerFile: durl }, 'user');
            var bar = document.getElementById('pocket-sticker-bar'); if (bar) bar.style.display = 'none';
            var meaning = meta ? meta.meaning : '表情包';
            var ctx = '（我给你发了一个表情包，含义大约是「' + meaning + '」。请像真人收到表情包那样，用角色语气自然回应；想回表情包就单独一行写 [表情包]档名（如 [表情包]开心）。）';
            app.fetchAI(ctx, role).then(function(reply) {
                var cleaned = String(reply || '').trim();
                if (!cleaned) return;
                var parsed = app.parseAIResponse(cleaned, role);
                var hasCard = parsed.messages && parsed.messages.some(function(s) { return s.type !== 'text'; });
                if (hasCard) {
                    app.dispatchSegments(parsed.messages, role);
                } else {
                    app.sendMessageCore(roleId, 'text', { text: cleaned }, 'ai');
                }
                role.lastMsg = '回复了表情包'; role.lastTime = app.getClockStr();
                app.renderChatMessages(); app.renderPocketChatList(); app.saveAll();
            });
        });
    },
    // 兼容旧调用
    sendSticker: function(file) {
        var roleId = app.activeRoleId;
        if (!roleId) return;
        app.sendMessageCore(roleId, 'sticker', { stickerFile: file }, 'user');
    },

    async getEmotionScore(history) {
        var cfg = app.config; if (!cfg.key) return 0;
        try {
            var msgs = [{ role: 'system', content: '评估以下对话的情绪浓度，只回复1到10的数字。' }].concat(history);
            var r;
// 统一使用 OpenAI 兼容格式
var resp = await app.requestTextAPI(cfg, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
    body: JSON.stringify({ model: cfg.model, messages: msgs })
});
var d = await resp.json();
r = d.choices?.[0]?.message?.content || '0';
            return parseInt(r, 10) || 0;
        } catch (e) {
            return 0;
        }
    },

    // 3. 辅助函数：自动沉淀用户发出去的最后一张转账卡片
    silentlySettleLastUserCard(text) {
        var cards = document.querySelectorAll('.packet-card');
        if (cards.length > 0) {
            for (var i = cards.length - 1; i >= 0; i--) {
                var lastCard = cards[i];
                if (!lastCard.getAttribute('onclick') || lastCard.getAttribute('onclick').indexOf('handlePacketClick') === -1) {
                    lastCard.classList.add('settled');
                    var statusEl = lastCard.querySelector('.p-hint-status');
                    if (statusEl) statusEl.innerText = text;
                    break;
                }
            }
        }
    },


fetchAI(text, role) {
    var cfg = app.config;
    if (!cfg.key) return Promise.resolve('请在设置中配置 API Key ♡');
    
    // [清洗拦截器] 提取净化过的历史记录并注入打样示例，防止模型在后台被坏习惯带偏
    var cleanedHistory = app.getCleanedHistory(role, 60, text, { includeCards: false, useWater: true });
    // 去掉刚存进历史的重复当前用户消息，避免发给AI两遍（忽略引用前缀与空白后比对）
    function _plainHistoryText(t) {
        return String(t || '').replace(/^\s*(【[^】]*】|（[^）]*）|\([^)]*\))\s*/g, '').replace(/\s+/g, ' ').trim();
    }
    if (cleanedHistory.length > 0) {
        var _normNew = _plainHistoryText(text);
        for (var _hi = cleanedHistory.length - 1; _hi >= 0; _hi--) {
            var lastHist = cleanedHistory[_hi];
            if (lastHist.role !== 'user') continue;
            var _normHist = _plainHistoryText(lastHist.content);
            if (_normHist === _normNew || (_normNew && _normHist && (_normHist.indexOf(_normNew) === 0 || _normNew.indexOf(_normHist) === 0))) {
                cleanedHistory.splice(_hi, 1);
            }
            break;
        }
    }
    var fewShots = app.getFewShotExamples(role);
    var history = fewShots.concat(cleanedHistory);

    // 分层开关：关闭则回退旧的 system 直拼逻辑
    var useLayering = app._featOn('pk_feat_layering', true);
    var msgs, useCache = false, layered = null, refBlock = '', refSections = [];

    if (useLayering) {
        layered = app._buildLayeredPrompt('chat', role, { userMessage: text });
        var ref = app._buildReferenceBlock(role, text, {});
        refBlock = ref.block;
        refSections = ref.sections;
        var userContent = refBlock ? refBlock + '\n\n' + text : text;
        var msgsForAI = history.concat([{ role: 'user', content: userContent }]);
        useCache = app._featOn('pk_feat_cache', true) && app._isClaudeModel(cfg);
        msgs = app._buildSystemMessages(layered, useCache).concat(msgsForAI);
    } else {
        var systemPrompt = app.getSystemPromptForRole(role, text);
        systemPrompt += app._aiQuoteCandidatesPrompt(role, text);
        msgs = [{ role: 'system', content: systemPrompt }].concat(history.concat([{ role: 'user', content: text }]));
    }

    // 括号清洗函数：删除括号及其内容
function cleanBrackets(reply) {
    if (!reply) return reply;
    // 先剥掉 TTS 语音标签（文字消息不允许出现语速/停顿/情绪标签）
    reply = app._stripTtsTags(reply);
    // 只删除超过5个字符的括号内容（旁白/动作），保留短语气词
    reply = reply.replace(/[（(][^）)]{6,}[）)]/g, '');
    reply = reply.replace(/\s+/g, ' ').trim();
    return reply;
}

    // 统一使用 OpenAI 兼容格式，不区分厂商
    console.log('润色请求开始，原文长度:', text.length);

    function _post(postMsgs) {
        return app.requestTextAPI(cfg, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + cfg.key
            },
            body: JSON.stringify({ model: cfg.model, messages: postMsgs })
        }).then(function(r) {
            return r.text().then(function(body) { return { ok: r.ok, status: r.status, body: body }; });
        });
    }

    var retriedWithoutCache = false;
    function _send(postMsgs) {
        return _post(postMsgs).then(function(res) {
            // 兜底：带缓存字段请求报错时，去掉缓存字段重试一次，本次不再加；不得影响发消息
            if (!res.ok && useCache && !retriedWithoutCache) {
                retriedWithoutCache = true;
                return _post(app._stripCacheFromMessages(postMsgs));
            }
            return res;
        });
    }

    return _send(msgs)
    .then(function(res) {
        if (!res.ok) return app._textAPIErrorReply(res.status, res.body);
        var responseText = res.body;
        if (String(responseText || '').indexOf('【AI请求失败】') === 0) return responseText;
        var d;
        try { d = JSON.parse(responseText); } catch (e) { return app._textAPIErrorReply(0, responseText, '接口返回的内容不是有效 JSON'); }
        if (d && d.error) return app._textAPIErrorReply(0, d, '');
        var reply = (d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
        // 调用日志：usage 原样记录，不假设字段名；只存字符数与条目 id/类型，不存正文
        try {
            var segChars = useLayering ? {
                l1: layered.l1.length, l2: layered.l2.length, reference: refBlock.length,
                history: JSON.stringify(history).length, user: text.length
            } : {};
            var _requestEntry = {
                ts: Date.now(), roleId: role && role.id, scene: 'chat', callType: 'chat',
                segmentChars: segChars,
                refItems: refSections.map(function(s) {
                    return { type: s.type, id: (s.items || []).map(function(i) { return i.id; }).join(','), chars: s.text.length };
                }),
                cache: !!useCache,
                usage: (d && d.usage) ? d.usage : undefined
            };
            app._recordRequestLog(_requestEntry);
        } catch (logErr) { /* 日志失败不影响发消息 */ }
        if (!String(reply || '').trim()) return app._textAPIErrorReply(0, d, '接口返回成功，但没有有效回复文本');
        return cleanBrackets(reply);
    })
    .catch(function(err) {
        return app._textAPIErrorReply(0, '', err && err.message ? err.message : '网络连接失败');
    });
},

_touchStartMsg: function(e, ts, type) {
    this._longPressTimer = setTimeout(function() {
        app.showMessageMenu(ts, type);
    }, 600);
    this._touchStartTs = ts;
    this._touchStartType = type;
},
_touchEndMsg: function(e, ts, type) {
    clearTimeout(this._longPressTimer);
},
_findMsg: function(ts) { return (app.chats[app.activeRoleId] || []).find(function(x) { return x.ts === ts; }); },
_msgVoiceText: function(m) { var t = (m && m.content && m.content.text) ? m.content.text : ''; return t.replace(/\([^)]*\)/g, '').replace(/<#[0-9.]+#>/g, '').trim(); },
_msgSourceText: function(m) {
    if (!m) return '';
    if (m.msgType === 'voice' || m.voice) return app._msgVoiceText(m);
    return m.content ? (m.content.text || '') : (m.text || '');
},
// 气泡下半段：转文字 / 翻译（各一条实线 + 内容）
_extraHtml: function(m, isVoice) {
    var h = '';
    if (isVoice && m.showVoiceText) {
        var vt = app._msgVoiceText(m);
        if (vt) h += '<div class="bubble-sep"></div><div class="bubble-extra">' + esc(vt) + '</div>';
    }
    if (m.translation && !m.translationHidden) h += '<div class="bubble-sep"></div><div class="bubble-extra">' + esc(m.translation) + '</div>';
    else if (app._translatingTs && app._translatingTs[m.ts]) h += '<div class="bubble-sep"></div><div class="bubble-extra is-loading">翻译中…</div>';
    return h;
},
_rerenderKeepScroll: function() {
    var box = document.getElementById('chat-detail-messages'); if (!box) return;
    var st = box.scrollTop; app.renderChatMessages(); box.scrollTop = st;
},
_flash: function(msg) {
    var host = document.querySelector('.phone-container') || document.body;
    var el = document.createElement('div'); el.className = 'yy-toast'; el.innerText = msg; host.appendChild(el);
    requestAnimationFrame(function() { el.classList.add('show'); });
    setTimeout(function() { el.classList.remove('show'); setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 300); }, 1400);
},
copyMsgText: function(ts) {
    var m = app._findMsg(ts); if (!m) return;
    var t = app._msgSourceText(m);
    if (!t) { app._flash('没有可复制的文字'); return; }
    var done = function(ok) { app._flash(ok ? '已复制' : '复制失败'); };
    var fallback = function() {
        try {
            var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:-1000px;opacity:0;'; document.body.appendChild(ta);
            ta.select(); ta.setSelectionRange(0, t.length);
            var ok = document.execCommand('copy'); document.body.removeChild(ta); done(ok);
        } catch (e) { done(false); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function() { done(true); }, fallback);
    else fallback();
},
toggleVoiceTranscript: function(ts) {
    var m = app._findMsg(ts); if (!m) return;
    if (m.showVoiceText) { m.showVoiceText = false; }
    else {
        if (!app._msgVoiceText(m)) { app.showModal('没有文字', '这条语音没有保存对应的文字，没法转出来。', '知道啦'); return; }
        m.showVoiceText = true;
    }
    app.saveAll(); app._rerenderKeepScroll();
},
// 译成什么：外语 → 中文；中文 → 英文
_detectTarget: function(text) {
    var han = (text.match(/[\u4e00-\u9fff]/g) || []).length, kana = (text.match(/[\u3040-\u30ff]/g) || []).length;
    var hangul = (text.match(/[\uac00-\ud7af]/g) || []).length, latin = (text.match(/[A-Za-z]/g) || []).length;
    if (kana > 0 || hangul > 0 || latin > han) return '中文';
    return '英文';
},
_callTranslate: function(text) {
    var cfg = app.config, target = app._detectTarget(text);
    var sys = '你是专业的翻译助手。只输出译文本身，不要解释，不要加引号，不要加任何前后缀。保留原文的语气、标点风格和换行。括号里的动作或旁白也一并翻译。';
    return app.requestTextAPI(cfg, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: '请把下面的内容翻译成' + target + '：\n\n' + text }] })
    }).then(function(r) { return r.text(); }).then(function(t) {
        var d; try { d = JSON.parse(t); } catch (e) { return ''; }
        var out = (d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
        return String(out).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    }).catch(function() { return ''; });
},
translateMsg: function(ts) {
    var m = app._findMsg(ts); if (!m) return;
    if (m.translation) { m.translationHidden = !m.translationHidden; app.saveAll(); app._rerenderKeepScroll(); return; }
    var src = (app._msgSourceText(m) || '').trim();
    if (!src) { app.showModal('没法翻译', '这条消息没有可翻译的文字。', '知道啦'); return; }
    if (!app.config || !app.config.key) { app.showModal('还没配置', '请先在设置里配置文字 API Key ♡', '知道啦'); return; }
    app._translatingTs = app._translatingTs || {};
    if (app._translatingTs[ts]) return;
    app._translatingTs[ts] = true; app._rerenderKeepScroll();
    app._callTranslate(src).then(function(res) {
        delete app._translatingTs[ts];
        if (res) { m.translation = res; m.translationHidden = false; app.saveAll(); }
        else { app._flash('翻译失败，请稍后再试'); }
        app._rerenderKeepScroll();
    });
},
showMessageMenu: function(ts, type) {
    var mask = document.getElementById('actionMenuMask');
    var titleEl = document.getElementById('menuTitle');
    var slot = document.getElementById('menuOptionsSlot');
    if (!slot) return;
    slot.innerHTML = '';
    titleEl.innerText = '消息选项';
    var _addBtn = function(label, fn) { var b = document.createElement('button'); b.className = 'sheet-btn'; b.innerText = label; b.onclick = function() { app.tracesCloseActionSheet(); fn(); }; slot.appendChild(b); };
    var _m = app._findMsg(ts);
    var _transLabel = (_m && _m.translation) ? (_m.translationHidden ? '显示翻译' : '收起翻译') : '翻译';
    if (_m && type !== 'call' && type !== 'state_update') _addBtn('引用', function() { app.quoteMsg(ts); });
    if (type === 'text') {
        _addBtn('复制', function() { app.copyMsgText(ts); });
        _addBtn(_transLabel, function() { app.translateMsg(ts); });
    }
    if (type === 'voice') {
        _addBtn((_m && _m.showVoiceText) ? '收起文字' : '转文字', function() { app.toggleVoiceTranscript(ts); });
        _addBtn(_transLabel, function() { app.translateMsg(ts); });
    }
    var deleteBtn = document.createElement('button');
    deleteBtn.className = 'sheet-btn';
    deleteBtn.innerText = '删除';
    deleteBtn.onclick = function() {
        app.deleteMsg(ts);
        app.tracesCloseActionSheet();
    };
    slot.appendChild(deleteBtn);
    var multiBtn = document.createElement('button');
    multiBtn.className = 'sheet-btn';
    multiBtn.innerText = '多选';
    multiBtn.onclick = function() {
        app.tracesCloseActionSheet();
        app.enterMultiSelectMode(ts);
    };
    slot.appendChild(multiBtn);
    // 存为长期记忆（只对文字消息可用）
    if (type === 'text') {
        var saveMemBtn = document.createElement('button');
        saveMemBtn.className = 'sheet-btn';
        saveMemBtn.innerText = '存为长期记忆';
        saveMemBtn.onclick = function() {
            app.tracesCloseActionSheet();
            app.openSaveMemoryPicker(ts);
        };
        slot.appendChild(saveMemBtn);
    }
    if (type === 'voice') {
        var regenBtn = document.createElement('button');
        regenBtn.className = 'sheet-btn';
        regenBtn.innerText = '重新说';
        regenBtn.onclick = function() {
            app.showModal('功能开发中', '重新生成语音功能即将上线 ✨', '确定');
            app.tracesCloseActionSheet();
        };
        slot.appendChild(regenBtn);
    }
    mask.classList.add('show');
},

_wrapMessageWithMenu: function(contentHtml, ts, type, msgTs) {
    if (!contentHtml) return '';
    if (!ts) return contentHtml;
    var clickAttr = 'onclick="app.handleMessageClick(' + (msgTs || ts) + ')"';
    return '<div class="msg-menu-wrapper" data-ts="' + ts + '" data-msgtype="' + (type || 'text') + '" ' + clickAttr + ' oncontextmenu="event.preventDefault();app.showMessageMenu(' + ts + ', \'' + (type || 'text') + '\')" ontouchstart="app._touchStartMsg(event, ' + ts + ', \'' + (type || 'text') + '\')" ontouchend="app._touchEndMsg(event, ' + ts + ', \'' + (type || 'text') + '\')" style="display:contents;">' + contentHtml + '</div>';
},

handleMessageClick: function(ts) {
    if (this.isMultiSelectMode) {
        this.toggleMessageSelection(ts);
    }
},

    openSaveMemoryPicker: function(ts) {
        var roleId = app.activeRoleId;
        if (!roleId) return;
        var msgs = app.chats[roleId] || [];
        var msg = msgs.find(function(m) { return m.ts === ts; });
        if (!msg) return;
        var text = msg.content ? (msg.content.text || '') : (msg.text || '');
        if (!text.trim()) return;
        
        var mask = document.getElementById('p-modal-mask');
        var titleEl = document.getElementById('p-modal-title');
        var bodyEl = document.getElementById('p-modal-body');
        var cancelBtn = document.getElementById('p-btn-cancel');
        var confirmBtn = document.getElementById('p-btn-confirm');
        if (!mask || !titleEl || !bodyEl || !cancelBtn || !confirmBtn) return;
        
        titleEl.innerText = '存进哪个标签？';
        var safeText = text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        bodyEl.innerHTML = 
            '<div style="font-size:12px; color:var(--text-sub); margin-bottom:10px; max-height:60px; overflow-y:auto; text-align:left; padding:8px; background:var(--bg-card); border-radius:8px;">' + safeText + '</div>' +
            '<div style="display:flex; flex-direction:column; gap:8px;">' +
                '<button onclick="app._doSaveMemory(\'' + escJs(ts) + '\', \'character_experience\', \'经历\')" style="padding:12px; border-radius:10px; border:1px solid var(--border-light); background:var(--bg-card); font-size:14px; color:var(--text-main); cursor:pointer;">经历</button>' +
                '<button onclick="app._doSaveMemory(\'' + escJs(ts) + '\', \'important_event\', \'重要节点\')" style="padding:12px; border-radius:10px; border:1px solid var(--border-light); background:var(--bg-card); font-size:14px; color:var(--text-main); cursor:pointer;">重要节点</button>' +
                '<button onclick="app._doSaveMemory(\'' + escJs(ts) + '\', \'preference\', \'喜好\')" style="padding:12px; border-radius:10px; border:1px solid var(--border-light); background:var(--bg-card); font-size:14px; color:var(--text-main); cursor:pointer;">喜好</button>' +
                '<button onclick="app._doSaveMemory(\'' + escJs(ts) + '\', \'user_related_fact\', \'用户事实\')" style="padding:12px; border-radius:10px; border:1px solid var(--border-light); background:var(--bg-card); font-size:14px; color:var(--text-main); cursor:pointer;">用户事实</button>' +
            '</div>';
        confirmBtn.style.display = 'none';
        cancelBtn.style.display = 'block';
        cancelBtn.innerText = '取消';
        cancelBtn.onclick = function() { app.closeModal(mask); };
        app.openModal(mask);
    },
    _doSaveMemory: function(ts, category, label) {
        var mask = document.getElementById('p-modal-mask');
        if (mask) app.closeModal(mask);
        var roleId = app.activeRoleId;
        if (!roleId) return;
        var msgs = app.chats[roleId] || [];
        var msg = msgs.find(function(m) { return m.ts === parseInt(ts); });
        if (!msg) return;
        var text = msg.content ? (msg.content.text || '') : (msg.text || '');
        if (!text.trim()) return;
        app._ceRuntimeAddLongTermMemory(roleId, text.trim(), category, 'manual', { importance: 80 });
        app._ceRuntimeConsolidateMemory(roleId);
        app.showModal('已保存', '已存入「' + label + '」', '好的');
    },

    // 删除消息后，根据剩余消息重新计算列表预览（避免残留已删除的最后一条）
    _refreshRoleLastMsg: function(roleId) {
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        if (!role) return;
        var msgs = app.chats[roleId] || [];
        var last = null;
        for (var i = msgs.length - 1; i >= 0; i--) {
            if (msgs[i] && app._msgPreviewText(msgs[i])) { last = msgs[i]; break; }
        }
        if (last) {
            role.lastMsg = app._msgPreviewText(last);
            // 保留原有的展示时间，避免把剩余消息的时间改成当前时刻
            if (!role.lastTime) role.lastTime = last.ts ? app.getClockStr() : '';
        } else {
            role.lastMsg = '开始聊天吧';
            role.lastTime = '';
        }
    },

    // 取一条消息在聊天列表里的预览文案（与 sendMessageCore 的标签规则保持一致）
    _msgPreviewText: function(m) {
        if (!m) return '';
        var c = m.content || {};
        if (m.msgType === 'text' || (!m.msgType && c.text)) return (c.text || m.text || '').trim();
        if (m.msgType === 'sticker') return '[表情包]';
        if (m.msgType === 'packet') return '[红包]' + (c.packetAmount || c.amount || '') + '元';
        if (m.msgType === 'location') return '[地点]' + (c.locationName || c.name || '');
        if (m.msgType === 'music') return '[一起听歌]' + (c.songTitle || '');
        if (m.msgType === 'voice') return '[语音]';
        if (m.msgType === 'image') return '[照片]';
        if (m.msgType === 'invite' || c.inviteText !== undefined) return '[见面邀约]' + (c.inviteText || '');
        return '';
    },

    deleteMsg(ts) {
        app.showModal('确认删除', '确定删除这条消息吗？', '确定删除', function() {
            var roleId = app.activeRoleId;
            var msgs = app.chats[roleId] || [];
            var target = msgs.find(function(m) { return m.ts === ts; });
            var callId = target && target.msgType === 'call_record' && target.content ? target.content.callId : null;
            app.chats[roleId] = msgs.filter(function(m) { return m.ts !== ts && !(callId && m.content && m.content.callId === callId); });
            if (callId) app.callRecords = (app.callRecords || []).filter(function(r) { return r.id !== callId; });
            app._refreshRoleLastMsg(roleId);
            app.saveAll(); app.renderChatMessages(); app.renderPocketChatList();
        });
    },
    
isMultiSelectMode: false,
selectedMessageIds: [],
multiSelectAnchorId: null,

enterMultiSelectMode: function(anchorTs) {
    this.isMultiSelectMode = true;
    this.selectedMessageIds = [];
    if (anchorTs) {
        this.selectedMessageIds.push(anchorTs);
        this.multiSelectAnchorId = anchorTs;
    }
    
    // === 修改导航栏 ===
    var backBtn = document.querySelector('#chat-detail-view .nav-back-btn');
    if (backBtn) {
        backBtn.innerHTML = '';
        backBtn.style.cssText = 'width:auto; height:40px; cursor:pointer; display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-left:0; background:transparent; border:none; box-shadow:none;';
        var cancelSpan = document.createElement('span');
        cancelSpan.innerText = '取消';
        cancelSpan.style.cssText = 'font-size:15px; font-weight:500; color:var(--text-main); cursor:pointer;';
        backBtn.appendChild(cancelSpan);
        backBtn.onclick = function() { app.exitMultiSelectMode(); };
    }
    // 移除返回箭头（通过清空伪元素）
    var styleSheet = document.createElement('style');
    styleSheet.id = 'multi-select-nav-style';
    styleSheet.textContent = '#chat-detail-view .nav-back-btn::before { display: none !important; }';
    document.head.appendChild(styleSheet);
    
    var titleEl = document.getElementById('chat-detail-title');
    if (titleEl) titleEl.innerText = '选择消息';
    
    var actionBtn = document.querySelector('#chat-detail-view .nav-action-btn');
    if (actionBtn) actionBtn.style.display = 'none';
    
    // === 隐藏输入区，显示删除栏 ===
    var inputRow = document.getElementById('dynamic-input-row');
    if (inputRow) inputRow.style.display = 'none';
    var deleteBar = document.getElementById('multi-select-delete-bar');
    if (deleteBar) {
        deleteBar.style.display = 'flex';
        deleteBar.style.borderTop = '1px solid var(--border-light)';
    }
    
    this.updateMultiSelectUI();
},

exitMultiSelectMode: function() {
    this.isMultiSelectMode = false;
    this.selectedMessageIds = [];
    this.multiSelectAnchorId = null;
    
    // === 恢复导航栏 ===
    var backBtn = document.querySelector('#chat-detail-view .nav-back-btn');
    if (backBtn) {
        backBtn.innerHTML = '';
        backBtn.style.cssText = '';
        backBtn.className = 'nav-back-btn';
        backBtn.onclick = function() { app.navigateTo('pocket'); };
    }
    // 移除临时样式
    var tempStyle = document.getElementById('multi-select-nav-style');
    if (tempStyle) tempStyle.remove();
    
    var titleEl = document.getElementById('chat-detail-title');
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (titleEl && role) titleEl.innerText = app._ceName(role);
    
    var actionBtn = document.querySelector('#chat-detail-view .nav-action-btn');
    if (actionBtn) actionBtn.style.display = '';
    
    // === 恢复输入区，隐藏删除栏 ===
    var inputRow = document.getElementById('dynamic-input-row');
    if (inputRow) inputRow.style.display = 'flex';
    var deleteBar = document.getElementById('multi-select-delete-bar');
    if (deleteBar) deleteBar.style.display = 'none';
    
    // === 恢复所有消息透明度 ===
    var msgBubbles = document.querySelectorAll('#chat-detail-messages .msg-bubble');
    for (var i = 0; i < msgBubbles.length; i++) {
        msgBubbles[i].style.opacity = '';
    }
    
    // === 移除气泡 ===
    var bubble = document.getElementById('selection-bubble');
    if (bubble) bubble.remove();
},

toggleMessageSelection: function(ts) {
    if (!this.isMultiSelectMode) return;
    var index = this.selectedMessageIds.indexOf(ts);
    if (index === -1) {
        this.selectedMessageIds.push(ts);
        if (this.selectedMessageIds.length === 1) {
            this.multiSelectAnchorId = ts;
        }
    } else {
        this.selectedMessageIds.splice(index, 1);
        if (this.selectedMessageIds.length === 0) {
            this.multiSelectAnchorId = null;
        } else {
            this.multiSelectAnchorId = this.selectedMessageIds[0];
        }
    }
    this.updateMultiSelectUI();
},

isMessageSelected: function(ts) {
    return this.isMultiSelectMode && this.selectedMessageIds.indexOf(ts) !== -1;
},

updateMultiSelectUI: function() {
    var titleEl = document.getElementById('chat-detail-title');
    if (titleEl) {
        var count = this.selectedMessageIds.length;
        titleEl.innerText = count > 0 ? '已选 ' + count + ' 条' : '选择消息';
    }
    
    var wrappers = document.querySelectorAll('#chat-detail-messages .msg-menu-wrapper');
    for (var i = 0; i < wrappers.length; i++) {
        var wrapper = wrappers[i];
        var ts = parseInt(wrapper.getAttribute('data-ts'));
        var content = wrapper.firstElementChild;
        if (content) {
            var selected = this.selectedMessageIds.indexOf(ts) !== -1;
            content.style.opacity = selected ? '1' : '0.5';
            if (content.classList && content.classList.contains('call-record-message')) content.classList.toggle('multi-selected', selected);
        }
    }
    
    var saveTracesBtn = document.getElementById('yy-save-traces-selected');
    if (saveTracesBtn) saveTracesBtn.style.display = this.selectedMessageIds.length > 0 ? 'inline-flex' : 'none';

    var deleteIcon = document.getElementById('multi-select-delete-icon');
    if (deleteIcon) {
        deleteIcon.style.opacity = this.selectedMessageIds.length > 0 ? '1' : '0.3';
        deleteIcon.style.pointerEvents = this.selectedMessageIds.length > 0 ? 'auto' : 'none';
    }
    
    this.renderSelectionBubble();
},

batchDeleteSelected: function() {
    var count = this.selectedMessageIds.length;
    if (count === 0) return;
    var that = this;
    app.showModal('确认删除', '共删除 ' + count + ' 条消息', '确定删除', function() {
        var roleId = app.activeRoleId;
        if (!roleId) return;
        var msgs = app.chats[roleId] || [];
        var removedCallIds = msgs.filter(function(m) { return that.selectedMessageIds.indexOf(m.ts) !== -1 && m.msgType === 'call_record' && m.content && m.content.callId; }).map(function(m) { return m.content.callId; });
        app.chats[roleId] = msgs.filter(function(m) {
            return that.selectedMessageIds.indexOf(m.ts) === -1 && !(m.content && m.content.callId && removedCallIds.indexOf(m.content.callId) !== -1);
        });
        if (removedCallIds.length) app.callRecords = (app.callRecords || []).filter(function(r) { return removedCallIds.indexOf(r.id) === -1; });
        app._refreshRoleLastMsg(roleId);
        app.saveAll();
        app.exitMultiSelectMode();
        app.renderChatMessages();
        app.renderPocketChatList();
    });
},


regenerateVoice: function(ts) {
    // TODO: 重新生成语音
    app.showModal('提示', '重新生成语音功能开发中', '确定');
},

    togglePlusPanel() { var panel = $('pocket-plus-panel'); var sb = document.getElementById('pocket-sticker-bar'); if (sb) sb.style.display = 'none'; panel.style.display = (panel.style.display === 'none' || !panel.style.display) ? 'block' : 'none'; },
    toggleStickerBar() { var bar = document.getElementById('pocket-sticker-bar'); if (!bar) return; var show = (bar.style.display === 'none' || !bar.style.display); bar.style.display = show ? 'flex' : 'none'; var panel = $('pocket-plus-panel'); if (panel) panel.style.display = 'none'; if (show) app.renderStickerBar(); },
    showInviteCard: function(text) {
        var overlay = document.getElementById('invite-overlay');
        var txt = document.getElementById('invite-card-text');
        var card = document.getElementById('invite-card');
        var btns = document.getElementById('invite-card-buttons');
        if (!overlay || !txt || !card || !btns) return;
        txt.innerText = text || '他约你见面';
        card.style.transform = '';
        card.style.opacity = '1';
        btns.style.opacity = '0';
        btns.style.transform = 'translateY(4px)';
        btns.style.pointerEvents = 'none';
        overlay.style.display = 'flex';
    },
    expandInviteCard: function() {
        var btns = document.getElementById('invite-card-buttons');
        if (!btns) return;
        btns.style.opacity = '1';
        btns.style.transform = 'translateY(0)';
        btns.style.pointerEvents = 'auto';
    },
    acceptInvite: function() {
        // 抓最近 10 条 Pocket 消息
        var roleId = app.activeRoleId;
        if (!roleId) { app.closeInviteCard(); return; }
        var role = app.roles.find(function(r) { return r.id === roleId; });
        if (!role) { app.closeInviteCard(); return; }
        var msgs = app.chats[roleId] || [];
        var recent = msgs.filter(function(m) { return m.msgType !== 'system_event' && m.msgType !== 'call_record' && !app._isHistDebugBubble(m); }).slice(-10);
        var lines = [];
        recent.forEach(function(m) {
            var speaker = (m.sender === 'user' || m.type === 'user') ? (app.user.homeName || '你') : app._ceName(role);
            var content = m.content ? (m.content.text || '') : (m.text || '');
            if (content) lines.push(speaker + '：' + content);
        });
        // 存到临时变量，给瞬息使用
        app._pendingPocketContext = lines.join('\n');
        // 关卡片
        var card = document.getElementById('invite-card');
        if (card) {
            card.style.transform = 'scale(1.1)';
            card.style.opacity = '0';
        }
        setTimeout(function() {
            app.closeInviteCard();
            // 跳进瞬息
            app.tracesActiveCharId = roleId;
            app.tracesContextSummary = app._pendingPocketContext;
            app.tracesContextMessages = [];
            app._pendingPocketContext = null;
            app.tracesStartEditor('chat');
        }, 320);
    },
    rejectInvite: function() {
        var card = document.getElementById('invite-card');
        if (card) {
            card.style.transform = 'translateY(16px)';
            card.style.opacity = '0';
        }
        setTimeout(function() { app.closeInviteCard(); }, 320);
    },
    closeInviteCard: function() {
        var overlay = document.getElementById('invite-overlay');
        if (overlay) overlay.style.display = 'none';
    },

    toggleTracesXpMode: function() {
        var roleId = app.tracesActiveCharId;
        if (!roleId) return;
        var isOn = app.xpModeActive[roleId] === true;
        if (isOn) {
            app.xpModeActive[roleId] = false;
        } else {
            app.xpModeActive[roleId] = true;
        }
        app._updateTracesXpModeBtn();
    },
    _updateTracesXpModeBtn: function() {
        var roleId = app.tracesActiveCharId;
        if (!roleId) return;
        var isOn = app.xpModeActive[roleId] === true;
        var btn = document.getElementById('traces-xp-mode-btn');
        if (btn) {
            btn.style.color = isOn ? '#e88fa8' : '';
            btn.style.opacity = isOn ? '1' : '0.4';
        }
    },

    toggleXpMode: function() {
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (!role) return;
        var isOn = app.xpModeActive[role.id] === true;
        // 关闭 + 面板
        var panel = $('pocket-plus-panel');
        if (panel) panel.style.display = 'none';
        if (isOn) {
            app.xpModeActive[role.id] = false;
            app._updateXpModeBtn();
            app.showModal('已退出', '已退出嘿咻模式', '确定');
        } else {
            app.showModal('进入嘿咻模式', '接下来的对话会更亲密 ꒰ᐢ. .ᐢ꒱₊˚⊹', '正有此意', function() {
                app.xpModeActive[role.id] = true;
                app._updateXpModeBtn();
            });
        }
    },
    _updateXpModeBtn: function() {
        var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
        if (!role) return;
        var isOn = app.xpModeActive[role.id] === true;
        var label = document.getElementById('xp-mode-label');
        if (label) {
            label.style.color = isOn ? '#e88fa8' : 'var(--text-sub)';
            label.style.fontWeight = isOn ? '600' : '400';
        }
    },
    toggleQR(show) { var el = document.getElementById('qr-pop'); if (!el) return; el.style.display = show ? 'flex' : 'none'; },

changeMeBg() {
    // Q弹果冻反馈（加入物理晃动感）
    var layer = document.getElementById('me-bg-layer');
    if (layer) {
        // 先瞬间压扁并缩小，带一点点下沉
        layer.style.transition = 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)';
        layer.style.transform = 'scale(0.9, 0.88) translateY(6px)';
        
        setTimeout(function() {
            // 回弹时故意“过头”放大一点（1.05倍），再弹回正常大小
            layer.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
            layer.style.transform = 'scale(1.04, 0.97) translateY(-2px)';
        }, 120);
        
        setTimeout(function() {
            // 最终平稳归位
            layer.style.transform = 'scale(1, 1) translateY(0)';
        }, 300);
    }

    // 触发文件选择
    var fi = document.createElement('input');
    fi.type = 'file';
    fi.accept = 'image/*';
    fi.onchange = function(e) {
        var file = e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function(ev) {
            var b64 = ev.target.result;
            var imageId = 'mebg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
            app.imageDB.save(imageId, b64).then(function() {
                app.user.meBg = imageId;
                app.saveAll();
                app.applyMeBg();
                app.showModal('设置成功', '个人主页背景已更新 ✨', '确定');
            }).catch(function(err) {
                console.warn('个人主页背景保存失败:', err);
                app.showModal('提示', '背景图片保存失败，请重试', '确定');
            });
        };
        reader.readAsDataURL(file);
    };
    fi.click();
},

applyMeBg() {
    var layer = document.getElementById('me-bg-layer');
    if (!layer) return;
    if (app.user.meBg) {
        if (app.user.meBg.indexOf('data:image/') === 0) {
            layer.style.background = 'url(' + app.user.meBg + ') center/cover no-repeat';
        } else {
            app.imageDB.get(app.user.meBg).then(function(data) {
                if (data) layer.style.background = 'url(' + data + ') center/cover no-repeat';
            }).catch(function() {});
        }
    } else {
        layer.style.background = 'linear-gradient(160deg,#d4e0ed 0%,#b8ccdd 40%,#a3bccf 100%)';
    }
    // 同步更新朋友圈封面（与「我」页面共用同一张背景）
    app._momentApplyCover();
},  
  
    showChatMoreMenu: function() {
    // 预留功能：删除好友等
    app.showModal('提示', '功能开发中\n后期可加入删除好友等操作', '确定');
},


addMemory: function(type, text) {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role || !text) return;
    app._ceWriteCharacter(role.id, function(c) {
        if (type === 'experiences') {
            if (!Array.isArray(c.longTermMemory)) c.longTermMemory = [];
            var now = Date.now();
            c.longTermMemory.push({ id: 'ce_mem_' + now + '_' + Math.random().toString(36).substr(2, 6), content: text, categories: ['character_experience'], tags: [], time: null, importance: null, relevance: [], source: 'manual', createdAt: now, updatedAt: now });
        } else if (type === 'habits') {
            if (!Array.isArray(c.personality.habits)) c.personality.habits = [];
            c.personality.habits.push(text);
        } else if (type === 'views') {
            if (!Array.isArray(c.personality.values)) c.personality.values = [];
            c.personality.values.push(text);
        }
    });
},

removeMemory: function(type, index) {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    app._ceWriteCharacter(role.id, function(c) {
        if (type === 'experiences') {
            var arr = Array.isArray(c.longTermMemory) ? c.longTermMemory.filter(function(m) { return m && Array.isArray(m.categories) && m.categories.indexOf('character_experience') !== -1; }) : [];
            var target = arr[index];
            if (target) { var pos = c.longTermMemory.indexOf(target); if (pos !== -1) c.longTermMemory.splice(pos, 1); }
        } else if (type === 'habits' && c.personality && Array.isArray(c.personality.habits)) {
            c.personality.habits.splice(index, 1);
        } else if (type === 'views' && c.personality && Array.isArray(c.personality.values)) {
            c.personality.values.splice(index, 1);
        }
    });
},

updateState: function(mood, concern, impression) {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    app._ceRuntimeUpdateState(role.id, { mood: mood, concern: concern, impression: impression }, 'manual');
},

addLog: function(entry) {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role || !entry) return;
    app._ceWriteCharacter(role.id, function(c) {
        var logs = app._ceLogStore(c);
        logs.push({ id: Date.now().toString() + '_' + Math.random().toString(36).substr(2, 6), text: entry, timestamp: new Date().toISOString() });
        if (logs.length > 30) logs.splice(0, logs.length - 30);
    });
},


openRoleSettings: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    app.caReturnTo = 'chat';
    // 直接显示角色档案页面（不走navigateTo，避免caInit重置回大厅）
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    var cav = document.getElementById('character-archive-view');
    if (cav) cav.classList.add('active');
    app.currentView = 'character-archive';
    var hall = document.getElementById('ca-layer-hall');
    var profile = document.getElementById('ca-layer-profile');
    var detail = document.getElementById('ca-layer-detail');
    if (hall) hall.style.display = 'none';
    if (detail) detail.style.display = 'none';
    // 角色的一切编辑统一进入角色档案主页
    app.caOpenProfile(role.id);
},

vitalsRoleId: null,
openVitals: function(roleId) {
    var id = (roleId != null) ? roleId : app.activeRoleId;
    var role = app.roles.find(function(r) { return r.id === id; });
    if (!role) return;
    app.vitalsRoleId = id;
    var ov = document.getElementById('vitals-overlay');
    if (!ov) return;
    ov.style.display = 'block';
    ov.setAttribute('aria-hidden', 'false');
    app.renderVitals();
},
closeVitals: function() {
    var ov = document.getElementById('vitals-overlay');
    if (!ov) return;
    ov.style.display = 'none';
    ov.setAttribute('aria-hidden', 'true');
    app.closeVitalsSheet();
},
vitalsOpenArchive: function() {
    var id = app.vitalsRoleId;
    app.closeVitals();
    if (id != null) {
        app.activeRoleId = id;
        try { app.openRoleSettings(); } catch (e) {}
    }
},
_vtWord: function(v) {
    if (v >= 80) return '很高';
    if (v >= 60) return '偏高';
    if (v >= 40) return '中';
    if (v >= 20) return '偏低';
    return '很低';
},
_vtMeter: function(key, label, val, cls, dot, showWord) {
    var valText = showWord ? (app._vtWord(val) + ' · ' + val) : (val + ' / 100');
    return '<div class="vt-meter">'
        + '<div class="vt-meter-top"><span class="vt-meter-name"><span class="vt-dot" style="background:' + dot + '"></span>' + label + '</span>'
        + '<span class="vt-meter-right"><span class="vt-step" onclick="app.vitalsStep(\'' + key + '\',-1)">−</span>'
        + '<span class="vt-meter-val">' + valText + '</span>'
        + '<span class="vt-step" onclick="app.vitalsStep(\'' + key + '\',1)">+</span></span></div>'
        + '<div class="vt-bar ' + cls + '"><i style="width:' + val + '%"></i></div></div>';
},
renderVitals: function() {
    var id = app.vitalsRoleId;
    var role = app.roles.find(function(r) { return r.id === id; });
    var box = document.getElementById('vt-scroll');
    if (!role || !box) return;
    var c = app._ceGetCharacter(id);
    if (!c) return;
    var state = c.state || {};
    var aff = app._ceEnsureAffection(id);
    var label = app._ceAffectionLabel(aff);
    var isEx = app._ceIsExStage(label);
    var affin = app._ceAffinityValues(id);
    var v = app._ceGetVitals(id);
    var name = app._ceName(role) || (role.name || '角色');
    var initial = name.charAt(0);
    var stages = ['陌生', '朋友', '暧昧', '恋人', '伴侣'];

    var h = '';
    // 头卡
    h += '<div class="vt-card cool"><div class="vt-hero">'
        + '<div class="vt-avatar" id="vt-avatar">' + esc(initial) + '</div>'
        + '<div class="vt-hero-mid"><div class="vt-hero-name">' + esc(name) + '</div>'
        + '<div class="vt-tags"><span class="vt-tag stage">' + esc(label) + '</span>'
        + '<span class="vt-tag">' + esc(aff.trend || '稳定') + '</span></div></div>'
        + '<div class="vt-hero-right"><div class="vt-hero-num">' + (aff.score || 0) + '<small>/100</small></div>'
        + '<div class="vt-hero-cap">感情浓度</div></div></div></div>';

    // 当前状态（文字，可点按改）
    h += '<div class="vt-card"><div class="vt-card-head"><span class="vt-card-title">当前状态</span><span class="vt-card-en">Now</span></div>'
        + '<div class="vt-state-row"><div class="vt-state-label"><span class="l"><i></i>当下情绪</span><span class="vt-edit-hint">点文字可改</span></div>'
        + '<div><span class="vt-mood" contenteditable="true" onblur="app.vitalsSaveText(\'mood\',this)">' + esc(state.mood || '（未记录）') + '</span></div></div>'
        + '<div class="vt-state-row"><div class="vt-state-label"><span class="l"><i></i>烦恼 / 牵挂</span><span class="vt-edit-hint">点文字可改</span></div>'
        + '<div class="vt-text" contenteditable="true" onblur="app.vitalsSaveText(\'concern\',this)">' + esc(state.concern || '（暂无）') + '</div></div>'
        + '<div class="vt-state-row"><div class="vt-state-label"><span class="l"><i></i>内心独白</span><span class="vt-edit-hint">点文字可改</span></div>'
        + '<div class="vt-text mono" contenteditable="true" onblur="app.vitalsSaveText(\'innerThought\',this)">' + esc(state.innerThought || '（暂无）') + '</div></div></div>';

    // 关系
    h += '<div class="vt-card"><div class="vt-card-head"><span class="vt-card-title">关系</span><span class="vt-card-en">Bond</span></div>'
        + app._vtMeter('love', '感情浓度', aff.score || 0, 'love', '#a9bddb', false)
        + app._vtMeter('trust', '信任', affin.trust, 'calm', '#b6bdc7', false)
        + app._vtMeter('intimacy', '肢体亲密意愿', affin.intimacy, 'indigo', '#c0c6cf', false)
        + '</div>';

    // 身体（精力/困倦/压力）
    h += '<div class="vt-card"><div class="vt-card-head"><span class="vt-card-title">身体</span><span class="vt-card-en">Body</span></div>'
        + app._vtMeter('energy', '精力', v.energy.value, 'calm', '#b6bdc7', true)
        + app._vtMeter('sleepy', '困倦', v.sleepy.value, 'indigo', '#c0c6cf', true)
        + app._vtMeter('stress', '压力 / 焦虑', v.stress.value, 'steel', '#9aa1ab', true)
        + '</div>';

    // 当下需求（陪伴）
    h += '<div class="vt-card"><div class="vt-card-head"><span class="vt-card-title">当下需求</span><span class="vt-card-en">Needs</span></div>'
        + app._vtMeter('company', '陪伴需求', v.company.value, 'calm', '#b6bdc7', true)
        + '</div>';

    // 手动调整 + 关系事件
    var segHtml = '<div class="vt-seg">' + stages.map(function(s) {
        return '<span class="' + (label === s ? 'on' : '') + '" onclick="app.vitalsSetStage(\'' + s + '\')">' + s + '</span>';
    }).join('') + '</div>';
    var sliderPct = aff.score || 0;
    h += '<div class="vt-card"><div class="vt-card-head"><span class="vt-card-title">手动调整</span><span class="vt-card-en">Adjust</span></div>'
        + segHtml
        + '<input class="vt-slider" type="range" min="0" max="100" value="' + sliderPct + '" onchange="app.vitalsSlider(this.value)" style="background:linear-gradient(90deg,rgba(130,160,205,.55) 0%,rgba(182,200,232,.6) ' + sliderPct + '%,rgba(120,132,148,.1) ' + sliderPct + '%)">'
        + '<div class="vt-slider-val">手动调整优先于自动变化</div>';
    if (isEx) {
        h += '<div class="vt-exbanner">当前为「' + esc(label) + '」，自动浓度变化已暂停</div>';
        h += '<div class="vt-event"><div class="vt-event-btn primary" onclick="app.vitalsReunion()">记为复合</div></div>';
    } else {
        h += '<div class="vt-event"><div class="vt-event-btn warn" onclick="app.openVitalsSheet()">记为分手…</div></div>';
    }
    h += '<div class="vt-reset" onclick="app.vitalsResetAuto()">恢复身体 / 需求的自动计算</div>';
    h += '</div>';

    // 变化历史
    var hist = Array.isArray(aff.history) ? aff.history.slice(-5).reverse() : [];
    h += '<div class="vt-card"><div class="vt-card-head"><span class="vt-card-title">变化历史</span></div>';
    if (hist.length === 0) {
        h += '<div style="font-size:12px;color:#b0b6bf;text-align:center;padding:8px 0;">暂无记录</div>';
    } else {
        hist.forEach(function(e) {
            var d = new Date(e.time || Date.now());
            var md = (d.getMonth() + 1) + '.' + d.getDate();
            var arrow = (e.delta < 0)
                ? '<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>'
                : '<svg viewBox="0 0 24 24"><polyline points="6 15 12 9 18 15"></polyline></svg>';
            var flow, delta;
            if (e.stageChange) {
                flow = esc(e.fromStage || '') + ' → ' + esc(e.toStage || '');
                delta = '关系';
            } else {
                flow = (e.from != null ? e.from : '?') + ' → ' + (e.to != null ? e.to : '?');
                delta = (e.delta > 0 ? '+' : '') + e.delta;
            }
            h += '<div class="vt-hist"><div class="vt-hist-arrow">' + arrow + '</div>'
                + '<div class="vt-hist-body"><div class="vt-hist-reason">' + esc(e.reason || '变化') + '</div>'
                + '<div class="vt-hist-flow">' + flow + '</div></div>'
                + '<div style="text-align:right;"><div class="vt-hist-delta">' + delta + '</div><div class="vt-hist-date">' + md + '</div></div></div>';
        });
    }
    h += '</div>';
    h += '<div class="vt-foot">指标随对话与时间变化 · 数值点 − / + 微调 · 文字点按可改 · 手动优先</div>';

    box.innerHTML = h;

    // 头像
    var av = app._ceAvatar(role);
    var avEl = document.getElementById('vt-avatar');
    if (avEl && av) {
        if (av.indexOf('data:') === 0) {
            avEl.innerHTML = '<img src="' + av + '" alt="">';
        } else if (av.indexOf('img_') === 0) {
            try {
                Promise.resolve(app.imageDB.get(av)).then(function(data) {
                    if (data && avEl) avEl.innerHTML = '<img src="' + data + '" alt="">';
                }).catch(function() {});
            } catch (e) {}
        }
    }
},
vitalsStep: function(key, d) {
    var id = app.vitalsRoleId;
    var c = app._ceGetCharacter(id);
    if (!c) return;
    var cur;
    if (key === 'love') { cur = (app._ceEnsureAffection(id).score || 0) + d; app._ceSetAffectionScore(id, cur, '手动微调'); }
    else if (key === 'trust' || key === 'intimacy') {
        var a = app._ceAffinityValues(id);
        app._ceSetAffinity(id, key, (key === 'trust' ? a.trust : a.intimacy) + d);
    } else if (['energy', 'sleepy', 'stress', 'company'].indexOf(key) !== -1) {
        var v = app._ceGetVitals(id);
        app._ceSetVital(id, key, v[key].value + d, true);
    }
    app.renderVitals();
},
vitalsSlider: function(value) {
    app._ceSetAffectionScore(app.vitalsRoleId, value, '手动设定');
    app.renderVitals();
},
vitalsSaveText: function(field, el) {
    var val = el ? el.textContent : '';
    app._ceSetStateText(app.vitalsRoleId, field, val);
},
vitalsSetStage: function(stage) {
    app._ceSetAffectionStage(app.vitalsRoleId, stage, '手动选择');
    app.renderVitals();
},
vitalsResetAuto: function() {
    app._ceResetVitalsAuto(app.vitalsRoleId);
    app.renderVitals();
},
openVitalsSheet: function() { var m = document.getElementById('vt-sheet-mask'); if (m) m.style.display = 'flex'; },
closeVitalsSheet: function() { var m = document.getElementById('vt-sheet-mask'); if (m) m.style.display = 'none'; },
vitalsConfirmBreakup: function(subType) {
    app.closeVitalsSheet();
    app.showModal('确认记为分手？', '这是明确的关系事件，将把关系阶段记为「' + subType + '」。\n吵架、冷淡不会自动走到这一步，需要你确认。', '确定', function() {
        app._ceBreakup(app.vitalsRoleId, subType, '分手');
        app.renderVitals();
    });
},
vitalsReunion: function() {
    app.showModal('确认记为复合？', '将从当前前任阶段回到「恋人」，感情浓度会恢复到恋人档。', '确定', function() {
        app._ceReunion(app.vitalsRoleId, '复合');
        app.renderVitals();
    });
},

deleteStateUpdateTip: function(ts) {
    var roleId = app.activeRoleId;
    if (!app.chats[roleId]) return;
    app.chats[roleId] = app.chats[roleId].filter(function(m) {
        return !(m.msgType === 'state_update' && m.ts === ts);
    });
    app.saveAll();
    app.renderChatMessages();
},


openFriendSettings: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role || role.id === 1) return;
    // 更新头像和昵称
    var avatarEl = document.getElementById('friend-avatar-display');
if (avatarEl) {
    if (app._ceAvatar(role) && app._ceAvatar(role).startsWith('data:')) {
        avatarEl.innerHTML = '<img src="' + esc(app._ceAvatar(role)) + '" style="width:100%;height:100%;object-fit:cover;">';
    } else if (app._ceAvatar(role) && app._ceAvatar(role).startsWith('img_')) {
        avatarEl.innerHTML = '<img src="" data-imgid="' + app._ceAvatar(role) + '" class="friend-avatar-img" style="width:100%;height:100%;object-fit:cover;display:none;" onerror="this.style.display=\'none\'"><span class="friend-avatar-placeholder" style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:20px;">' + esc(app._ceName(role).charAt(0)) + '</span>';
        // 异步加载（延迟以确保 DOM 更新）
        setTimeout(function() {
            var img = avatarEl.querySelector('.friend-avatar-img');
            if (img) {
                var imgId = img.getAttribute('data-imgid');
                if (imgId) {
                    app.imageDB.get(imgId).then(function(data) {
                        if (data) {
                            img.src = data;
                            img.style.display = 'block';
                            var placeholder = avatarEl.querySelector('.friend-avatar-placeholder');
                            if (placeholder) placeholder.style.display = 'none';
                        } else {
                            img.style.display = 'none';
                        }
                    }).catch(function() {
                        img.style.display = 'none';
                    });
                }
            }
        }, 200);
    } else {
        avatarEl.innerHTML = app._ceName(role).charAt(0);
    }
}
    var nameEl = document.getElementById('friend-name-display');
    if (nameEl) nameEl.innerText = app._ceName(role);
    // 更新语音状态
    app.updateFriendVoiceStatus();
    // 加载语音配置到详情页
    app.loadVoiceConfigToFriend();
    // 加载开关状态
    app.loadFriendSwitches();
    app.navigateTo('friend-settings-view');
},

closeFriendSettings: function() {
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    document.getElementById('chat-detail-view').classList.add('active');
    app.currentView = 'chat-detail';
    // 关闭语音详情页
    var detail = document.getElementById('friend-voice-detail');
    if (detail) detail.style.display = 'none';
},

editFriendName: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    app.quickEditTarget = 'friendName';
    $('quick-edit-title').innerText = '修改备注名';
    $('quick-edit-input').value = app._ceName(role);
    $('pop-quick-edit').style.display = 'flex';
},

updateFriendVoiceStatus: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    var voice = app._ceGetVoice(role);
    var enabled = voice.enabled === true;
    var statusEl = document.getElementById('friend-voice-status');
    if (statusEl) {
        statusEl.innerHTML = (enabled ? '已开启' : '已关闭') + ' <span style="font-size:16px;color:var(--text-caption);">›</span>';
    }
},

openVoiceSettingsInFriend: function() {
    var detail = document.getElementById('friend-voice-detail');
    if (!detail) return;
    if (detail.style.display === 'block') {
        detail.style.display = 'none';
        return;
    }
    detail.style.display = 'block';
    app.loadVoiceConfigToFriend();
},

closeVoiceDetailInFriend: function() {
    var detail = document.getElementById('friend-voice-detail');
    if (detail) detail.style.display = 'none';
},

loadVoiceConfigToFriend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    var voice = app._ceGetVoice(role);
    var enabled = voice.enabled === true;
    var voiceId = voice.voiceId || '';
    var frequency = voice.frequency !== undefined ? voice.frequency : 50;
    var track = document.getElementById('friend-voice-switch-track');
    var thumb = document.getElementById('friend-voice-switch-thumb');
    app._setSwitchState(track ? track.closest('.ui-switch') : null, enabled);
    var idInput = document.getElementById('friend-voice-id-input');
    if (idInput) idInput.value = voiceId;
    var slider = document.getElementById('friend-voice-freq-slider');
    var numberInput = document.getElementById('friend-voice-freq-number');
    var display = document.getElementById('friend-voice-freq-display');
    if (slider) slider.value = frequency;
    if (numberInput) numberInput.value = frequency;
    if (display) display.innerText = frequency;
},

toggleVoiceEnabledFriend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    var current = app._ceGetVoice(role).enabled;
    app._ceWriteVoice(role.id, { enabled: !current });
    var track = document.getElementById('friend-voice-switch-track');
    var thumb = document.getElementById('friend-voice-switch-thumb');
    app._setSwitchState(track ? track.closest('.ui-switch') : null, !current);
    app.updateFriendVoiceStatus();
},

syncVoiceFreqFriend: function() {
    var slider = document.getElementById('friend-voice-freq-slider');
    var numberInput = document.getElementById('friend-voice-freq-number');
    var display = document.getElementById('friend-voice-freq-display');
    if (slider && numberInput) {
        numberInput.value = slider.value;
        if (display) display.innerText = slider.value;
    }
},

syncVoiceFreqFromNumberFriend: function() {
    var slider = document.getElementById('friend-voice-freq-slider');
    var numberInput = document.getElementById('friend-voice-freq-number');
    var display = document.getElementById('friend-voice-freq-display');
    if (slider && numberInput) {
        var val = parseInt(numberInput.value, 10);
        if (isNaN(val)) val = 50;
        if (val < 0) val = 0;
        if (val > 100) val = 100;
        slider.value = val;
        numberInput.value = val;
        if (display) display.innerText = val;
    }
},

saveVoiceSettingsFriend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    var idInput = document.getElementById('friend-voice-id-input');
    var slider = document.getElementById('friend-voice-freq-slider');
    var patch = {};
    if (idInput) patch.voiceId = idInput.value.trim();
    if (slider) { var freqValue = parseInt(slider.value, 10); patch.frequency = isNaN(freqValue) ? 50 : freqValue; }
    app._ceWriteVoice(role.id, patch);
    app.updateFriendVoiceStatus();
    app.showModal('保存成功', '语音设置已保存', '确定');
},

previewVoiceIdFriend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    var voiceIdInput = document.getElementById('friend-voice-id-input');
    var voiceId = voiceIdInput ? voiceIdInput.value.trim() : app._ceGetVoice(role).voiceId.trim();
    if (!voiceId) { app.showModal('提示', '请先填写 Voice ID', '确定'); return; }

    var groupId = localStorage.getItem('minimax_group_id') || '';
    var apiKey = localStorage.getItem('minimax_api_key') || '';
    if (!groupId || !apiKey) { app.showModal('提示', '请先在「设置 → 语音生成」中配置参数', '确定'); return; }

    app.showModal('试听中', '正在唤醒声音...', '确定');
    app.requestMiniMaxTTS({
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: localStorage.getItem('minimax_model') || 'speech-02-turbo',
            text: '你好，这是我的声音，听听看感觉怎么样？',
                                                voice_setting: {
    voice_id: voiceId
},
            audio_setting: { format: 'mp3', channel: 1, sample_rate: 32000, bitrate: 128000 }
        })
    })
    .then(r => r.json())
    .then(json => {
        if (json.base_resp && json.base_resp.status_code !== 0) {
            app.showModal('试听失败', '错误: ' + (json.base_resp.status_msg || '参数或密钥无效'), '确定');
            return;
        }
        var hexString = json.data && json.data.audio;
        if (!hexString) { app.showModal('试听失败', '未获取到音频数据', '确定'); return; }
        
        var len = hexString.length;
        var byteArray = new Uint8Array(len / 2);
        for (var j = 0; j < len; j += 2) byteArray[j / 2] = parseInt(hexString.substring(j, j + 2), 16);
        var blobUrl = URL.createObjectURL(new Blob([byteArray], { type: 'audio/mpeg' }));
        var audio = new Audio(blobUrl);
        audio.play();
        app.showModal('试听成功', '正在播放...', '确定');
    })
    .catch(e => { app.showModal('试听失败', '网络错误，请检查连接', '确定'); });
},


loadFriendSwitches: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    var pinnedChat = app._ceGetPocketValue(role, 'pinnedChat', false);
    [['pinnedChat', pinnedChat]].forEach(function(item) {
        var track = document.getElementById('friend-switch-' + item[0]);
        var thumb = document.getElementById('friend-switch-thumb-' + item[0]);
        app._setSwitchState(track ? track.closest('.ui-switch') : null, item[1]);
    });
    app.updateFriendVoiceStatus();
},

toggleFriendSwitch: function(type) {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    if (type !== 'pinnedChat') return;
    var current = app._ceGetPocketValue(role, type, false);
    app._ceWritePocketValue(role.id, type, !current);
    app.loadFriendSwitches();
},

setRoleBehaviorEnabled: function(type, enabled) {
    var roleId = this.caCurrentRoleId || this.activeRoleId;
    var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
    if (!role) return;
    app._ceWriteBehaviorValue(role.id, type, enabled === true);
},

_ceGetPhoneCallIntensity: function(role) {
    var c = role ? this._ceGetCharacter(role.id) : null;
    var value = c && c.settings && c.settings.behavior ? c.settings.behavior.proactivePhoneCallIntensity : '';
    return ['low', 'medium', 'high'].indexOf(value) !== -1 ? value : 'medium';
},

setRolePhoneCallIntensity: function(value) {
    var roleId = this.caCurrentRoleId || this.activeRoleId;
    if (['low', 'medium', 'high'].indexOf(value) === -1) return;
    this._ceWriteCharacter(roleId, function(c) {
        c.settings = c.settings || {};
        c.settings.behavior = c.settings.behavior || {};
        c.settings.behavior.proactivePhoneCallIntensity = value;
    });
},

toggleRoleBehavior: function(type) {
    var roleId = this.caCurrentRoleId || this.activeRoleId;
    var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
    if (!role) return;
    app._ceWriteBehaviorValue(role.id, type, !app._ceGetBehaviorValue(role, type));
    app.caOpenDetail('behavior', '互动行为');
},

updateRoleBehaviorFrequencyPreview: function(key, value) {
    var el = document.getElementById('ca-frequency-value-' + key);
    if (el) el.textContent = Math.max(1, Math.min(14, Math.round(Number(value) || 1))) + ' 天';
},

saveRoleBehaviorFrequency: function(key, value) {
    var roleId = this.caCurrentRoleId || this.activeRoleId;
    var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
    if (!role) return;
    app._ceWriteBehaviorFrequency(role.id, key, value);
    this.updateRoleBehaviorFrequencyPreview(key, app._ceGetBehaviorFrequency(role, key));
},

confirmDeleteFriend: function() {
    var role = app.roles.find(function(r) { return r.id === app.activeRoleId; });
    if (!role) return;
    app.showModal('删除好友', '确定删除好友「' + app._ceName(role) + '」吗？\n\n删除后：\n• 聊天记录将被清空\n• 该角色不再出现在聊天列表\n• 角色仍保留在角色档案中\n• 以后想聊可从角色档案重新添加', '删除', function() {
        app.deleteFriend();
    });
},

deleteFriend: function() {
    var roleId = app.activeRoleId;
    if (!roleId) return;
    var role = app.roles.find(function(r) { return r.id === roleId; });
    if (!role) return;
    var roleName = app._ceName(role);
    // 只移出Talky，不删除角色本体
    app._ceSetTalkyEnabled(roleId, false);
    // 清理Talky聊天记录
    delete app.chats[roleId];
    app.saveAll();
    app.closeFriendSettings();
    app.navigateTo('pocket');
    app.renderPocketChatList();
    app.showModal('已删除', '已删除好友「' + roleName + '」\n聊天记录已清空，角色仍保留在角色档案中', '确定');
},

openRoleHome: function() {
    app.showModal('角色主页', '功能开发中 ✨\n（朋友圈、信件、相册、音乐）', '确定');
},


    deleteRole(id) {
        if (id === 1) return;
        app.showModal('确认删除', '确定删除吗？聊天记录也将消失。', '确定删除', function() {
            app.roles = app.roles.filter(function(r) { return r.id !== id; });
            delete app.chats[id]; app.saveAll(); app.navigateTo('pocket');
        });
    },

confirmCreateRole: async function() {
    if (app._creatingRoleLock) return;
    app._creatingRoleLock = true;
    
    var name = document.getElementById('new-role-name').value.trim();
    if (!name) { app.showModal('提示', '请输入真名', '确定'); app._creatingRoleLock = false; return; }
    var realName = name;
    var tags = app._tags || [];
    var relationship = document.getElementById('new-role-relationship').value.trim();
    var detailed = document.getElementById('new-role-prompt').value.trim();

    var roleId = app._editingRoleId;
    if (roleId) {
        var role = app.roles.find(function(r) { return r.id === roleId; });
        if (role) {
            app._ceWriteCharacter(role.id, function(c) {
                c.profile.name = name;
                c.profile.tags = Array.isArray(tags) ? tags.slice() : [];
                c.userPersona.relationshipToCharacter = relationship;
                c.personality.raw = detailed;
                if (app.tempAvatar) c.profile.avatar = app.tempAvatar;
            });
            app.showModal('保存成功', '角色已更新', '确定');
            app._clearEditState();
            app._editingRoleId = null;
            app._creatingRoleLock = false;
            app.navigateTo('pocket');
            return;
        }
    }

    var mask = document.getElementById('p-modal-mask');
    document.getElementById('p-modal-title').innerText = '✨ AI 正在分析人设';
    document.getElementById('p-modal-body').innerText = '正在提取经历、习惯、观点...';
    document.getElementById('p-btn-cancel').style.display = 'none';
    var confirmBtn = document.getElementById('p-btn-confirm');
    confirmBtn.style.display = 'none';
    app.openModal(mask);

    var extracted = { experiences: [], habits: [], views: [] };
    if (app.config.key && detailed) {
        try {
            var sysPrompt = '从以下人设描述中提取：经历（过去发生的事件）、习惯（经常做的事）、观点（对事物的看法）。每条一句话。输出格式：经历：xxx；习惯：xxx；观点：xxx。不要有多余解释。';
            var cfg = app.config;
            var res = await app.requestTextAPI(cfg, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
                body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: detailed }] })
            });
            var data = await res.json();
            var response = data.choices[0].message.content;
            if (response) {
                var expMatch = response.match(/经历[：:]\s*(.+?)(?=习惯|$)/);
                var habMatch = response.match(/习惯[：:]\s*(.+?)(?=观点|$)/);
                var vieMatch = response.match(/观点[：:]\s*(.+?)$/);
                if (expMatch) extracted.experiences = expMatch[1].split(/[;；]/).map(function(s){return s.trim();}).filter(function(s){return s;});
                if (habMatch) extracted.habits = habMatch[1].split(/[;；]/).map(function(s){return s.trim();}).filter(function(s){return s;});
                if (vieMatch) extracted.views = vieMatch[1].split(/[;；]/).map(function(s){return s.trim();}).filter(function(s){return s;});
            }
        } catch(e) { console.warn(e); }
    }

    // 关闭 AI 提取弹窗
    app.closeModal(mask);

    app.creatingRole = true;
    var newRole = {
        id: Date.now(),
        name: name,
        avatar: app.tempAvatar || '',
        tags: tags,
        relationship: relationship,
        prompt: detailed,
        lastMsg: '开始聊天吧',
        lastTime: app.getClockStr(),
        isSystem: false,
        memories: {
            experiences: extracted.experiences.slice(0,5),
            habits: extracted.habits.slice(0,5),
            views: extracted.views.slice(0,5)
        },
        state: { mood: '', concern: '' },
        goals: [],
        logs: [],
        activeWorldbook: app.activeWorldbookId || 'wb_default',
        activePersonaId: app.activePersonaId || 'preset_default_persona'
    };
    app.roles.push(newRole);
    if (!app.characterEngine || app.characterEngine.schemaVersion !== 1 || app.characterEngine.migrationVersion !== 1 || !Array.isArray(app.characterEngine.characters)) {
        app.characterEngine = { schemaVersion: 1, migrationVersion: 1, characters: [] };
    }
    app.characterEngine.characters.push({
        id: newRole.id,
        profile: { name: name, avatar: app.tempAvatar || '', realName: realName, basicInfo: '', intro: '', tags: Array.isArray(tags) ? tags.slice() : [] },
        personality: { raw: detailed },
        userPersona: { personaId: app.activePersonaId || 'preset_default_persona', relationshipToCharacter: relationship || null },
        worldview: { worldbookId: app.activeWorldbookId || 'wb_default' },
        relationships: [], state: { mood: '', innerThought: '', concern: '' }, moodHistory: [],
        goals: { active: [], completed: [] }, longTermMemory: [],
        meta: { createdAt: Date.now(), updatedAt: Date.now(), schemaVersion: 1, stats: {}, legacy: { roleFields: {}, unclassifiedMemories: [], unclassifiedLogs: [], unknownFields: {} } },
        apps: { talky: { enabled: false } },
        settings: { pocket: { moments: null, letters: null, canSendMessage: null, canSendImage: null, autoLifeUpdate: null, pinnedChat: null }, behavior: {}, voice: { enabled: false, voiceId: '', frequency: 50 } }
    });
    app._ceSaveEngine();
    app.saveAll();
    app._clearEditState();
    app._editingRoleId = null;
    app.creatingRole = false;
    app._creatingRoleLock = false;
    app.navigateTo('character-archive-view');
    app.showModal('创建成功', '角色已添加\n\n想让他更立体？去角色档案继续完善', '好的');
},

    renderPersonaList() {
        var activeEl = document.getElementById('active-persona-name');
        var active = app.personas.find(function(p) { return p.id === app.activePersonaId; });
        if (activeEl) activeEl.innerText = active ? '● ' + active.name : '未启用';
        var list = document.getElementById('persona-list'); if (!list) return;
        list.innerHTML = app.personas.map(function(p) {
            var isActive = p.id === app.activePersonaId;
            var descPreview = (p.desc || '').replace(/\n/g, ' ').substring(0, 50); if (p.desc && p.desc.length > 50) descPreview += '...';
            return '<div class="chat-item" style="border-bottom:1px solid var(--border-light);cursor:pointer;' + (isActive ? 'background:var(--bg-box);' : '') + '" onclick="app.openPersonaEdit(\'' + escJs(p.id) + '\')">' +
                '<div style="flex:1;min-width:0;"><div style="font-size:15px;color:var(--text-main);font-weight:500;">' + esc(p.name) + '</div><div style="font-size:13px;color:var(--text-sub);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(descPreview) + '</div></div>' +
                '<button type="button" class="ui-switch' + (isActive ? ' is-on' : '') + '" role="switch" aria-checked="' + isActive + '" aria-label="启用此人设" style="margin-left:8px;" onclick="event.stopPropagation();app.togglePersonaActive(\'' + escJs(p.id) + '\',this)"><span class="ui-switch-track"></span><span class="ui-switch-thumb"></span></button></div>';
        }).join('');
    },

    _setSwitchState(control, enabled) {
        if (!control) return;
        control.classList.toggle('is-on', !!enabled);
        control.setAttribute('aria-checked', enabled ? 'true' : 'false');
    },
    _syncExclusiveSwitches(control, selected) {
        if (!control) return;
        var scope = control.closest('.view-panel');
        if (!scope) return;
        scope.querySelectorAll('.ui-switch').forEach(function(sw) {
            var on = sw === selected;
            app._setSwitchState(sw, on);
            var row = sw.closest('.chat-item');
            if (row) row.style.background = on ? 'var(--bg-box)' : 'transparent';
        });
    },
    togglePersonaActive(id, control) {
        app.activePersonaId = (app.activePersonaId === id) ? 'preset_default_persona' : id;
        localStorage.setItem('pk_activePersonaId', app.activePersonaId);
        if (control) {
            app._syncExclusiveSwitches(control, app.activePersonaId === id ? control : null);
            var active = app.personas.find(function(p) { return p.id === app.activePersonaId; });
            var activeEl = document.getElementById('active-persona-name');
            if (activeEl) activeEl.innerText = active ? '● ' + active.name : '未启用';
        } else app.renderPersonaList();
    },

    
    openPersonaEdit(id) {
        var p = app.personas.find(function(x) { return x.id === id; }); if (!p) return;
        app.editingPersonaId = id;
        document.getElementById('persona-edit-title').innerText = p.isPreset ? '查看人设' : '编辑人设';
        document.getElementById('edit-persona-name').value = p.name; document.getElementById('edit-persona-desc').value = p.desc || '';
        document.getElementById('persona-delete-btn').style.display = p.isPreset ? 'none' : 'block';
        if (p.isPreset) { document.getElementById('edit-persona-name').disabled = true; document.getElementById('edit-persona-desc').disabled = true; var sb = document.querySelector('#persona-edit-view button[onclick="app.savePersonaEdit()"]'); if (sb) sb.style.display = 'none'; }
        else { document.getElementById('edit-persona-name').disabled = false; document.getElementById('edit-persona-desc').disabled = false; var sb2 = document.querySelector('#persona-edit-view button[onclick="app.savePersonaEdit()"]'); if (sb2) sb2.style.display = ''; }
        app.navigateTo('persona-edit-view');
    },

    savePersonaEdit() {
        var id = app.editingPersonaId;
        if (!id) { var name = document.getElementById('edit-persona-name').value.trim(); if (!name) return; app.personas.push({ id: 'persona_' + Date.now(), name: name, desc: document.getElementById('edit-persona-desc').value.trim(), isPreset: false }); localStorage.setItem('pk_personas', JSON.stringify(app.personas)); app.navigateTo('persona-config-view'); return; }
        var p = app.personas.find(function(x) { return x.id === id; }); if (!p || p.isPreset) return;
        p.name = document.getElementById('edit-persona-name').value.trim() || p.name; p.desc = document.getElementById('edit-persona-desc').value.trim();
        localStorage.setItem('pk_personas', JSON.stringify(app.personas)); app.navigateTo('persona-config-view');
    },

    deleteCurrentPersona() {
        var id = app.editingPersonaId; var p = app.personas.find(function(x) { return x.id === id; }); if (!p || p.isPreset) return;
        app.showModal('确认删除', '确定删除人设「' + p.name + '」吗？', '确定删除', function() {
            app.personas = app.personas.filter(function(x) { return x.id !== id; });
            if (app.activePersonaId === id) app.activePersonaId = 'preset_default_persona';
            localStorage.setItem('pk_personas', JSON.stringify(app.personas)); localStorage.setItem('pk_activePersonaId', app.activePersonaId);
            app.navigateTo('persona-config-view');
        });
    },


    renderXpModePage() {
        var activeEl = document.getElementById('active-xp-mode-name');
        var active = app.xpModeTemplates.find(function(x) { return x.id === app.activeXpModeId; });
        if (activeEl) activeEl.innerText = active ? '● ' + active.name : '未启用';
        var list = document.getElementById('xp-mode-list'); if (!list) return;
        list.innerHTML = app.xpModeTemplates.map(function(x) {
            var isActive = x.id === app.activeXpModeId;
            var descPreview = (x.desc || '').replace(/\n/g, ' ').substring(0, 50);
            if (x.desc && x.desc.length > 50) descPreview += '...';
            return '<div class="chat-item" style="border-bottom:1px solid var(--border-light);cursor:pointer;' + (isActive ? 'background:var(--bg-box);' : '') + '" onclick="app.openXpModeEdit(\'' + escJs(x.id) + '\')">' +
                '<div style="flex:1;min-width:0;"><div style="font-size:15px;color:var(--text-main);font-weight:500;">' + esc(x.name) + '</div><div style="font-size:13px;color:var(--text-sub);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(descPreview) + '</div></div>' +
                '<button type="button" class="ui-switch' + (isActive ? ' is-on' : '') + '" role="switch" aria-checked="' + isActive + '" aria-label="启用此模式" style="margin-left:8px;" onclick="event.stopPropagation();app.setActiveXpMode(\'' + escJs(x.id) + '\',this)"><span class="ui-switch-track"></span><span class="ui-switch-thumb"></span></button>' +
                (x.isPreset ? '' : '<span role="button" aria-label="删除" style="color:var(--text-sub);cursor:pointer;padding:4px;margin-left:4px;display:flex;" onclick="event.stopPropagation();app.deleteXpMode(\'' + escJs(x.id) + '\')"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"></use></svg></span>') +
                '</div>';
        }).join('');
    },
    setActiveXpMode(id, control) {
        app.activeXpModeId = id;
        localStorage.setItem('pk_activeXpModeId', id);
        if (control) {
            app._syncExclusiveSwitches(control, control);
            var active = app.xpModeTemplates.find(function(x) { return x.id === id; });
            var activeEl = document.getElementById('active-xp-mode-name');
            if (activeEl) activeEl.innerText = active ? '● ' + active.name : '未启用';
        } else app.renderXpModePage();
    },
    deleteXpMode(id) {
        var x = app.xpModeTemplates.find(function(t) { return t.id === id; });
        if (!x || x.isPreset) return;
        app.showModal('确认删除', '确定删除模板「' + x.name + '」吗？', '确定删除', function() {
            app.xpModeTemplates = app.xpModeTemplates.filter(function(t) { return t.id !== id; });
            if (app.activeXpModeId === id) app.activeXpModeId = 'xp_preset_default';
            localStorage.setItem('pk_xpModeTemplates', JSON.stringify(app.xpModeTemplates));
            localStorage.setItem('pk_activeXpModeId', app.activeXpModeId);
            app.renderXpModePage();
        });
    },
    openXpModeEdit(id) {
        if (id) {
            var x = app.xpModeTemplates.find(function(t) { return t.id === id; });
            if (!x) return;
            app.editingXpModeId = id;
            document.getElementById('xp-mode-edit-title').innerText = x.isPreset ? '查看模板' : '编辑模板';
            document.getElementById('edit-xp-mode-name').value = x.name;
            document.getElementById('edit-xp-mode-name').disabled = x.isPreset;
            document.getElementById('edit-xp-mode-desc').value = x.desc || '';
            document.getElementById('edit-xp-mode-desc').disabled = x.isPreset;
            document.getElementById('xp-mode-delete-btn').style.display = x.isPreset ? 'none' : 'block';
        } else {
            app.editingXpModeId = null;
            document.getElementById('xp-mode-edit-title').innerText = '新建模板';
            document.getElementById('edit-xp-mode-name').value = '';
            document.getElementById('edit-xp-mode-name').disabled = false;
            document.getElementById('edit-xp-mode-desc').value = '';
            document.getElementById('edit-xp-mode-desc').disabled = false;
            document.getElementById('xp-mode-delete-btn').style.display = 'none';
        }
        app.navigateTo('xp-mode-edit-view');
    },
    saveXpModeEdit() {
        var name = document.getElementById('edit-xp-mode-name').value.trim();
        var desc = document.getElementById('edit-xp-mode-desc').value.trim();
        if (!name) { app.showModal('提示', '请输入模板名称', '确定'); return; }
        var id = app.editingXpModeId;
        if (id) {
            var x = app.xpModeTemplates.find(function(t) { return t.id === id; });
            if (!x || x.isPreset) return;
            x.name = name;
            x.desc = desc;
        } else {
            var newId = 'xp_' + Date.now();
            app.xpModeTemplates.push({ id: newId, name: name, desc: desc, isPreset: false });
            app.activeXpModeId = newId;
            localStorage.setItem('pk_activeXpModeId', newId);
        }
        localStorage.setItem('pk_xpModeTemplates', JSON.stringify(app.xpModeTemplates));
        app.editingXpModeId = null;
        app.navigateTo('xp-mode-config-view');
    },
    deleteCurrentXpMode() {
        var id = app.editingXpModeId;
        if (!id) return;
        app.editingXpModeId = null;
        app.deleteXpMode(id);
        setTimeout(function() { app.navigateTo('xp-mode-config-view'); }, 300);
    },
    importXpMode() {
        var fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.txt,.json';
        fi.onchange = function(e) {
            var file = e.target.files[0]; if (!file) return;
            var reader = new FileReader();
            reader.onload = function(ev) {
                var content = ev.target.result;
                var fileName = file.name.replace(/\.(txt|json)$/i, '');
                if (file.name.endsWith('.json')) {
                    try {
                        var json = JSON.parse(content);
                        if (Array.isArray(json)) {
                            json.forEach(function(item) {
                                if (item.name && item.desc !== undefined) {
                                    app.xpModeTemplates.push({ id: 'xp_' + Date.now() + Math.random().toString(36).substr(2, 6), name: item.name, desc: item.desc, isPreset: false });
                                }
                            });
                        } else if (json.name && json.desc !== undefined) {
                            app.xpModeTemplates.push({ id: 'xp_' + Date.now() + Math.random().toString(36).substr(2, 6), name: json.name, desc: json.desc, isPreset: false });
                        }
                    } catch(err) {
                        app.showModal('导入失败', 'JSON 解析失败', '知道啦');
                        return;
                    }
                } else {
                    app.xpModeTemplates.push({ id: 'xp_' + Date.now() + Math.random().toString(36).substr(2, 6), name: fileName, desc: content.trim(), isPreset: false });
                }
                localStorage.setItem('pk_xpModeTemplates', JSON.stringify(app.xpModeTemplates));
                app.renderXpModePage();
                app.showModal('导入成功', '模板已导入', '确定');
            };
            reader.readAsText(file);
        };
        fi.click();
    },

    renderStylePage() {
        var allStyles = app.customStyles; var active = allStyles.find(function(s) { return s.id === app.activeStyleId; });
        var activeEl = document.getElementById('active-style-name'); if (activeEl) activeEl.innerText = active ? '● ' + active.name : '未启用';
        var presetList = document.getElementById('preset-style-list'); var customList = document.getElementById('custom-style-list'); if (!presetList || !customList) return;
        presetList.innerHTML = allStyles.filter(function(s) { return s.isPreset; }).map(function(s) {
            var isActive = s.id === app.activeStyleId;
            return '<div class="chat-item" style="border-bottom:1px solid var(--border-light);' + (isActive ? 'background:var(--bg-box);' : '') + '"><span style="flex:1;font-size:15px;color:var(--text-main);font-weight:500;">' + esc(s.name) + '</span><button type="button" class="ui-switch' + (isActive ? ' is-on' : '') + '" role="switch" aria-checked="' + isActive + '" aria-label="启用此文风" onclick="event.stopPropagation();app.setActiveStyle(\'' + escJs(s.id) + '\',this)"><span class="ui-switch-track"></span><span class="ui-switch-thumb"></span></button></div>';
        }).join('');
        var cst = allStyles.filter(function(s) { return !s.isPreset; });
        if (cst.length === 0) { customList.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-sub);font-size:13px;">暂无自定义文风</div>'; }
        else { customList.innerHTML = cst.map(function(s) { var isActive = s.id === app.activeStyleId; return '<div class="chat-item" style="border-bottom:1px solid var(--border-light);' + (isActive ? 'background:var(--bg-box);' : '') + '"><span style="flex:1;font-size:15px;color:var(--text-main);font-weight:500;">' + esc(s.name) + '</span><button type="button" class="ui-switch' + (isActive ? ' is-on' : '') + '" role="switch" aria-checked="' + isActive + '" aria-label="启用此文风" style="margin-right:8px;" onclick="event.stopPropagation();app.setActiveStyle(\'' + escJs(s.id) + '\',this)"><span class="ui-switch-track"></span><span class="ui-switch-thumb"></span></button><span role="button" aria-label="删除" style="color:var(--text-sub);cursor:pointer;padding:4px;display:flex;" onclick="event.stopPropagation();app.deleteStyle(\'' + escJs(s.id) + '\')"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"></use></svg></span></div>'; }).join(''); }
    },

    setActiveStyle(id, control) {
        app.activeStyleId = id;
        localStorage.setItem('pk_activeStyle', id);
        if (control) {
            app._syncExclusiveSwitches(control, control);
            var active = app.customStyles.find(function(s) { return s.id === id; });
            var activeEl = document.getElementById('active-style-name');
            if (activeEl) activeEl.innerText = active ? '● ' + active.name : '未启用';
        } else app.renderStylePage();
    },

    deleteStyle(id) {
        var style = app.customStyles.find(function(s) { return s.id === id; }); if (!style || style.isPreset) return;
        app.showModal('确认删除', '确定删除文风「' + style.name + '」吗？', '确定删除', function() {
            app.customStyles = app.customStyles.filter(function(s) { return s.id !== id; });
            if (app.activeStyleId === id) app.activeStyleId = 'preset_default';
            localStorage.setItem('pk_customStyles', JSON.stringify(app.customStyles)); localStorage.setItem('pk_worldbooks', JSON.stringify(app.worldbooks)); localStorage.setItem('pk_activeStyle', app.activeStyleId); app.renderStylePage();
        });
    },

    importStyles() {
        var fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.txt,.json';
        fi.onchange = function(e) {
            var file = e.target.files[0]; if (!file) return; var reader = new FileReader();
            reader.onload = function(ev) {
                var content = ev.target.result; var fileName = file.name.replace(/\.(txt|json)$/i, '');
                if (file.name.endsWith('.json')) { try { var json = JSON.parse(content); if (Array.isArray(json)) { json.forEach(function(item) { if (item.name && item.desc !== undefined) { app.customStyles.push({ id: 'style_' + Date.now() + Math.random(), name: item.name, desc: item.desc, isPreset: false }); } }); } } catch (err) { app.showModal('导入失败', 'JSON 解析失败，请检查文件格式～', '知道啦'); return; } }
                else { app.customStyles.push({ id: 'style_' + Date.now() + Math.random(), name: fileName, desc: content.trim(), isPreset: false }); }
                localStorage.setItem('pk_customStyles', JSON.stringify(app.customStyles)); app.renderStylePage(); app.showModal('导入成功', '文风导入成功～', '确定');
            };
            reader.readAsText(file);
        };
        fi.click();
    },

    openRoleLetters() { var role = app.roles.find(function(r) { return r.id === app.activeRoleId; }); if (!role || role.id === 1) return; $('role-letters-title').innerText = app._ceName(role) + '的信'; app.renderRoleLetters(); app.navigateTo('role-letters'); },
    renderRoleLetters() { var content = $('role-letters-content'); if (!content) return; var roleId = app.activeRoleId; if (!roleId) return; var letters = app.getLetters(roleId).slice().reverse(); if (letters.length === 0) { content.innerHTML = '<div style="text-align:center;color:var(--text-sub);padding:60px;">还没有信哦 ♡</div>'; return; } content.innerHTML = letters.map(function(l, i) { var preview = l.content.replace(/\n/g, ' ').substring(0, 40); return '<div class="letter-list-item' + (l.read ? ' read' : '') + '" onclick="app.openRoleLetter(' + roleId + ',' + (letters.length - 1 - i) + ')"><div class="unread-dot"></div><div style="flex:1;min-width:0;"><div class="letter-date">' + esc(l.date) + '</div><div class="letter-preview">' + esc(preview) + '...</div></div></div>'; }).join(''); },
    openRoleLetter(roleId, index) { var letters = app.getLetters(roleId); if (index < 0 || index >= letters.length) return; letters[index].read = true; app.saveLetters(roleId, letters); app.renderRoleLetters(); app.updateMailboxBadge(); app.showEnvelope(letters[index].content); },

    _momentCompose: null,
    _momentJellyBound: false,
    _momentScrollKeep: 0,
    _momentSheetState: null,

    _momentEscape: function(s) { var d = document.createElement('div'); d.textContent = (s == null ? '' : String(s)); return d.innerHTML; },
    _momentEscapeReg: function(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); },

    // 只保留 B/I/U/br 等白名单标签，其余全部降级为文本（防粘贴注入）
    _momentSanitizeHtml: function(html) {
        var allow = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, BR: 1 };
        var stripped = String(html || '').replace(/<\s*(script|style|iframe|object|embed|img|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, '').replace(/<\s*(script|style|iframe|object|embed|img|link|meta)[^>]*\/?>/gi, '');
        var wrap = document.createElement('div');
        wrap.innerHTML = stripped;
        var snapshot = Array.prototype.slice.call(wrap.childNodes);
        for (var i = 0; i < snapshot.length; i++) {
            var n = snapshot[i];
            if (n.nodeType !== 1) continue;
            if (allow[n.tagName]) {
                while (n.attributes.length > 0) n.removeAttribute(n.attributes[0].name);
            } else {
                if (n.tagName === 'DIV' || n.tagName === 'P') {
                    var br = document.createElement('br');
                    n.parentNode.insertBefore(br, n);
                }
                while (n.firstChild) n.parentNode.insertBefore(n.firstChild, n);
                n.parentNode.removeChild(n);
            }
        }
        return wrap.innerHTML;
    },

    // @ 与 #话题 染色：@ 只能匹配真实存在的角色/人设名
    _momentDecorate: function(html) {
        var names = [];
        app.roles.forEach(function(r) { if (r.id !== 1) { var n = app._ceName(r); if (n && names.indexOf(n) === -1) names.push(n); } });
        app.personas.forEach(function(p) { if (p.name && names.indexOf(p.name) === -1) names.push(p.name); });
        names.sort(function(a, b) { return b.length - a.length; });
        if (names.length > 0) {
            var re = new RegExp('@(' + names.map(app._momentEscapeReg).join('|') + ')', 'g');
            html = html.replace(re, '<span class="mt-mention">@$1</span>');
        }
        html = html.replace(/#([^#<>\s]+)/g, '<span class="mt-topic">#$1</span>');
        return html;
    },

    _momentRoleById: function(id) { return app.roles.find(function(r) { return String(r.id) === String(id); }); },

    // 两个角色是否同属一个世界书
    _momentSameWorld: function(roleA, roleB) {
        var wa = app._ceWorldbookId(roleA) || roleA.activeWorldbook || 'wb_default';
        var wb = app._ceWorldbookId(roleB) || roleB.activeWorldbook || 'wb_default';
        return String(wa) === String(wb);
    },

    // 角色间是否“认识”：读取现有关系系统 relationships，双向任一记录即可；无记录默认不认识
    _momentRolesKnow: function(roleA, roleB) {
        if (!roleA || !roleB || roleA.id === roleB.id) return false;
        if (!app._momentSameWorld(roleA, roleB)) return false;
        function pointsTo(list, targetId) {
            if (!Array.isArray(list)) return false;
            for (var i = 0; i < list.length; i++) {
                var item = list[i];
                var v = null;
                if (typeof item === 'object' && item) {
                    v = item.targetId != null ? item.targetId : (item.target != null ? item.target : (item.characterId != null ? item.characterId : (item.roleId != null ? item.roleId : item.id)));
                } else { v = item; }
                if (v != null && String(v) === String(targetId)) return true;
            }
            return false;
        }
        return pointsTo(app._ceRelationships(roleA), roleB.id) || pointsTo(app._ceRelationships(roleB), roleA.id);
    },

    // 角色是否属于某个人设的世界线（角色 CE 里绑定的用户人设必须一致，避免串人设）
    _momentRoleKnowPersona: function(role, personaId) {
        var up = app._ceUserPersona(role);
        var pid = (up && up.personaId) || role.activePersonaId || 'preset_default_persona';
        return String(pid) === String(personaId || 'preset_default_persona');
    },

    // 某角色能否看到某条朋友圈（世界 / 人设世界线 / 不可见名单）
    _momentRoleCanSee: function(role, m) {
        if (!role || role.id === 1) return false;
        if (String(m.authorId) === String(role.id)) return true;
        if (m.visibility && m.visibility.type === 'exclude' && Array.isArray(m.visibility.excludeRoleIds)) {
            for (var i = 0; i < m.visibility.excludeRoleIds.length; i++) {
                if (String(m.visibility.excludeRoleIds[i]) === String(role.id)) return false;
            }
        }
        var roleWb = app._ceWorldbookId(role) || role.activeWorldbook || 'wb_default';
        if (m.authorType === 'role') {
            var author = app._momentRoleById(m.authorId);
            if (!author) return false;
            return app._momentSameWorld(role, author) && app._momentRolesKnow(role, author);
        }
        // 用户发的帖：世界书一致 + 未被排除即可见（人设不做严格限制）
        if (String(roleWb) !== String(m.worldbookId || 'wb_default')) return false;
        return true;
    },

    _momentMomentsEnabled: function(role) {
        return !!role && app._ceGetBehaviorValue(role, 'proactiveMoments');
    },

    _momentFormatTime: function(ts) {
        var d = new Date(ts), now = new Date();
        var diff = Date.now() - ts;
        function hm(x) { return x.getHours().toString().padStart(2, '0') + ':' + x.getMinutes().toString().padStart(2, '0'); }
        if (diff < 60000) return '刚刚';
        if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
        var today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        var that0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        var dayDiff = Math.round((today0 - that0) / 86400000);
        if (dayDiff <= 0) return '今天 · ' + hm(d);
        if (dayDiff === 1) return '昨天 · ' + hm(d);
        if (dayDiff === 2) return '前天 · ' + hm(d);
        if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日';
        return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
    },

    // 方形头像内部结构：img_ 走 IndexedDB 异步加载，否则首字占位
    _momentAvatarInner: function(authorType, authorId, name) {
        var avatar = '';
        if (authorType === 'user') { avatar = app.user.avatar || ''; }
        else { var role = app._momentRoleById(authorId); avatar = role ? app._ceAvatar(role) : ''; }
        var label = app._momentEscape((name || '?').charAt(0));
        if (avatar && String(avatar).indexOf('img_') === 0) {
            return '<img class="mt-avatar-load" data-imgid="' + app._momentEscape(avatar) + '" style="width:100%;height:100%;object-fit:cover;display:none;"><span>' + label + '</span>';
        }
        if (avatar) return '<img src="' + app._momentEscape(avatar) + '" style="width:100%;height:100%;object-fit:cover;">';
        return label;
    },

    _momentLoadAvatars: function(container) {
        var imgs = container.querySelectorAll('.mt-avatar-load');
        imgs.forEach(function(img) {
            var imgId = img.getAttribute('data-imgid');
            if (!imgId) return;
            app.imageDB.get(imgId).then(function(data) {
                if (data) { img.src = data; img.style.display = 'block'; var ph = img.parentElement.querySelector('span'); if (ph) ph.style.display = 'none'; }
            }).catch(function() {});
        });
    },

    renderMoments: function() {
        var scroller = $('mt-scroller');
        if (!scroller) return;
        if (!app._momentJellyBound) { app._momentBindJelly(); app._momentJellyBound = true; }
        // 封面：与 PocketChat「我」页面共用同一张背景（app.user.meBg）
        app._momentApplyCover();
        // 个人资料（读取现有用户数据，不另建存储）
        var pa = $('mt-profile-avatar');
        if (pa) pa.innerHTML = app._momentAvatarInner('user', 'user', app.user.homeName || '我');
        var pn = $('mt-profile-name'); if (pn) pn.innerText = app.user.homeName || '寄信人';
        var pnote = $('mt-profile-note'); if (pnote) pnote.innerText = app.user.bio || '记录一些日常';
        app._momentLoadAvatars(document.getElementById('pocket-tab-moments'));
        app._momentRenderNoticeBar();
        // 动态列表（用户视角：自己可见全部；不可见名单只限制角色）
        var feed = $('mt-feed-list');
        if (!feed) return;
        var keepTop = scroller.scrollTop;
        if (!app.moments || app.moments.length === 0) {
            feed.innerHTML = '<div class="mt-empty">还没有动态<br>点右上角 ＋ 发第一条朋友圈</div>';
            scroller.scrollTop = 0;
            return;
        }
        var list = app.moments.slice().sort(function(a, b) { return a.ts - b.ts; });
        var html = '';
        for (var i = list.length - 1; i >= 0; i--) html += app._momentRenderPost(list[i]);
        feed.innerHTML = html;
        app._momentLoadAvatars(feed);
        app._momentLoadPostImages(feed);
        scroller.scrollTop = keepTop;
    },

    _momentLoadPostImages: function(root) {
        if (!root) return;
        root.querySelectorAll('.mt-post-image[data-image-id]').forEach(function(img) {
            if (img.dataset.loaded === '1') return;
            img.dataset.loaded = '1';
            app.imageDB.get(img.dataset.imageId).then(function(data) {
                if (data && img.isConnected) img.src = data;
                else if (img.isConnected) img.style.display = 'none';
            }).catch(function() { if (img.isConnected) img.style.display = 'none'; });
        });
    },

    _momentRenderPost: function(m) {
        var name = app._momentEscape(m.authorName || '未知');
        var paClass = 'mt-pa-' + ((Math.abs(Number(m.authorId) || 0) % 4) + 1);
        var bodyHtml;
        if (m.authorType === 'user') {
            bodyHtml = app._momentDecorate(m.html || app._momentEscape(m.text || ''));
        } else {
            bodyHtml = app._momentDecorate(app._momentEscape(m.text || '').replace(/\n/g, '<br>'));
        }
        var userLiked = m.likes && m.likes.some(function(l) { return l.type === 'user'; });
        var likeCount = m.likes ? m.likes.length : 0;
        var commentCount = m.comments ? m.comments.length : 0;
        var mark = m.authorType === 'user' ? app._momentEscape(m.personaName || '我') : 'LIFE';
        var commentsHtml = '';
        if (m.comments) {
            for (var i = 0; i < m.comments.length; i++) {
                var c = m.comments[i];
                var reply = c.replyToName ? '<span class="mt-reply-to">回复 ' + app._momentEscape(c.replyToName) + '：</span>' : '：';
                commentsHtml += '<div class="mt-comment"><strong>' + app._momentEscape(c.authorName) + '</strong>' + reply +
                    '<span class="mt-comment-text">' + app._momentDecorate(app._momentEscape(c.text || '')) + '</span>' +
                    '<button class="mt-comment-reply-btn" onclick="app.momentReplyTo(\'' + escJs(m.id) + '\',\'' + escJs(c.id) + '\')">回复</button></div>';
            }
        }
        return '<article class="mt-post" data-mid="' + m.id + '">' +
            '<div class="mt-post-head"><div class="mt-post-avatar ' + paClass + '">' + app._momentAvatarInner(m.authorType, m.authorId, m.authorName || '?') + '</div>' +
            '<div class="mt-post-meta"><div class="mt-post-name">' + name + '</div><div class="mt-post-time">' + app._momentFormatTime(m.ts) + '</div></div>' +
            '<div class="mt-post-mark">' + mark + '</div></div>' +
            '<div class="mt-post-text">' + bodyHtml + '</div>' +
            (m.imageIds && m.imageIds.length ? '<div class="mt-post-images ' + (m.imageIds.length === 1 ? 'one' : '') + '">' + m.imageIds.map(function(id) { return '<img class="mt-post-image" data-image-id="' + app._momentEscape(id) + '" alt="朋友圈图片" loading="lazy" onclick="app.momentOpenImageViewer(&quot;' + escJs(id) + '&quot;)">'; }).join('') + '</div>' : '') +
            '<div class="mt-actions">' +
            '<button class="mt-action' + (userLiked ? ' mt-liked' : '') + '" onclick="app.momentToggleLike(\'' + escJs(m.id) + '\')"><svg viewBox="0 0 24 24"><path d="M20.8 8.7c0 5.2-8.8 10.3-8.8 10.3S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z"/></svg><span>' + likeCount + '</span></button>' +
            '<button class="mt-action" onclick="app.momentShowCommentForm(\'' + escJs(m.id) + '\')"><svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2 .8-4A7.5 7.5 0 1 1 20 11.5Z"/></svg><span>' + commentCount + '</span></button>' +
            '<button class="mt-action mt-more-btn" onclick="app.momentDeletePost(\'' + escJs(m.id) + '\')" aria-label="更多"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg></button>' +
            '</div>' +
            '<div class="mt-comments">' + commentsHtml + '</div>' +
            '<div class="mt-comment-form"><input class="mt-comment-input" placeholder="写下评论……" onkeydown="if(event.key===\'Enter\')app.momentSendComment(this)"><button class="mt-comment-send" onclick="app.momentSendComment(this)">发送</button></div>' +
            '</article>';
    },

    momentChangeCover: function() { app.changeMeBg(); },
    _momentApplyCover: function() {
        var coverEl = $('mt-cover-el');
        if (!coverEl) return;
        if (app.user.meBg) {
            if (String(app.user.meBg).indexOf('data:image/') === 0) {
                coverEl.style.background = 'url(' + app.user.meBg + ') center/cover no-repeat';
            } else {
                app.imageDB.get(app.user.meBg).then(function(data) {
                    if (data) coverEl.style.background = 'url(' + data + ') center/cover no-repeat';
                }).catch(function() {});
            }
        } else {
            coverEl.style.background = 'linear-gradient(160deg,#d4e0ed 0%,#b8ccdd 40%,#a3bccf 100%)';
        }
    },

    _momentBindJelly: function() {
        var scroller = $('mt-scroller'), jelly = $('mt-jelly');
        if (!scroller || !jelly) return;
        var startY = 0, pulling = false;
        scroller.addEventListener('touchstart', function(e) {
            if (scroller.scrollTop <= 0) { startY = e.touches[0].clientY; pulling = true; }
        }, { passive: true });
        scroller.addEventListener('touchmove', function(e) {
            if (!pulling) return;
            var distance = e.touches[0].clientY - startY;
            if (distance > 0 && scroller.scrollTop <= 0) {
                var pull = Math.min(distance, 100);
                jelly.style.transform = 'scaleY(' + (1 + pull / 700) + ')';
                jelly.style.borderRadius = '0 0 ' + Math.min(pull * 0.14, 16) + 'px ' + Math.min(pull * 0.14, 16) + 'px';
            } else if (distance <= 0) { app._momentResetJelly(); }
        }, { passive: true });
        scroller.addEventListener('touchend', function() { if (pulling) app._momentResetJelly(); pulling = false; }, { passive: true });
    },

    _momentResetJelly: function() {
        var jelly = $('mt-jelly');
        if (!jelly) return;
        jelly.style.transition = 'transform .45s cubic-bezier(.34,1.56,.64,1),border-radius .45s ease';
        jelly.style.transform = 'scaleY(1)';
        jelly.style.borderRadius = '0';
        setTimeout(function() { jelly.style.transition = ''; }, 480);
    },

    _momentEnsureNotifications: function() { if (!Array.isArray(app.momentNotifications)) app.momentNotifications = []; },
    _momentAddNotification: function(type, role, moment, text) {
        app._momentEnsureNotifications();
        app.momentNotifications.unshift({
            id: 'n_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            type: type,
            fromRoleId: role ? role.id : '',
            fromRoleName: role ? app._ceName(role) : '系统',
            momentId: moment ? moment.id : '',
            momentText: moment ? (moment.text || '').substring(0, 40) : '',
            commentText: text || '',
            ts: Date.now(),
            read: false
        });
        if (app.momentNotifications.length > 100) app.momentNotifications.length = 100;
        app.saveAll();
        if (app.currentView === 'pocket' && app.pocketActiveTab === 'moments') app._momentRenderNoticeBar();
    },
    _momentUnreadCount: function() {
        app._momentEnsureNotifications();
        return app.momentNotifications.filter(function(n) { return !n.read; }).length;
    },
    _momentRenderNoticeBar: function() {
        var bar = $('mt-notice-bar');
        if (!bar) return;
        var cnt = app._momentUnreadCount();
        if (cnt > 0) {
            bar.classList.add('show');
            var label = $('mt-notice-count');
            if (label) label.innerText = cnt + '条新消息';
        } else {
            bar.classList.remove('show');
        }
    },
    momentShowNotifications: function() {
        app._momentEnsureNotifications();
        var panel = $('mt-notifications-panel');
        if (!panel) return;
        var list = $('mt-notif-list');
        if (!list) return;
        if (app.momentNotifications.length === 0) {
            list.innerHTML = '<div class="mt-notif-empty">还没有互动消息</div>';
        } else {
            var html = '';
            for (var i = 0; i < app.momentNotifications.length; i++) {
                var n = app.momentNotifications[i];
                var actionText = n.type === 'like' ? '赞了你的朋友圈' : '评论了你的朋友圈';
                var textHtml = n.type === 'comment' ? '<div class="mt-notif-text">' + app._momentEscape(n.commentText) + '</div>' : '';
                var avatarInner = app._momentAvatarInner('role', n.fromRoleId, n.fromRoleName || '?');
                html += '<div class="mt-notif-item-wrap" data-nid="' + n.id + '">' +
                    '<div class="mt-notif-item" onclick="app.momentJumpToMoment(\'' + escJs(n.id) + '\',\'' + escJs(n.momentId) + '\')">' +
                    '<div class="mt-notif-avatar">' + avatarInner + '</div>' +
                    '<div class="mt-notif-body">' +
                    '<div class="mt-notif-name">' + app._momentEscape(n.fromRoleName) + '</div>' +
                    '<div class="mt-notif-action">' + actionText + '</div>' +
                    textHtml +
                    '<div class="mt-notif-time">' + app._momentFormatTime(n.ts) + '</div>' +
                    '</div>' +
                    '<div class="mt-notif-preview">' + app._momentEscape(n.momentText) + '</div>' +
                    '</div>' +
                    '<div class="mt-notif-delete" onclick="app.momentDeleteNotification(\'' + escJs(n.id) + '\')">删除</div>' +
                    '</div>';
            }
            list.innerHTML = html;
            app._momentLoadAvatars(list);
            app._momentBindSwipeDelete(list);
        }
        panel.classList.add('show');
        app.momentNotifications.forEach(function(n) { n.read = true; });
        app.saveAll();
        app._momentRenderNoticeBar();
    },
    momentClearNotifications: function() {
        if (app.momentNotifications.length === 0) return;
        app.showModal('清空互动消息', '确定清空所有互动消息吗？', '确定清空', function() {
            app.momentNotifications = [];
            app.saveAll();
            app.momentShowNotifications();
            app._momentRenderNoticeBar();
        });
    },
    momentDeleteNotification: function(nid) {
        var idx = -1;
        for (var i = 0; i < app.momentNotifications.length; i++) {
            if (app.momentNotifications[i].id === nid) { idx = i; break; }
        }
        if (idx !== -1) app.momentNotifications.splice(idx, 1);
        app.saveAll();
        app.momentShowNotifications();
        app._momentRenderNoticeBar();
    },
    _momentBindSwipeDelete: function(container) {
        var items = container.querySelectorAll('.mt-notif-item-wrap');
        items.forEach(function(wrap) {
            var item = wrap.querySelector('.mt-notif-item');
            var startX = 0, curX = 0, swiping = false, opened = false;
            item.addEventListener('touchstart', function(e) {
                startX = e.touches[0].clientX;
                swiping = true;
                item.style.transition = 'none';
            }, { passive: true });
            item.addEventListener('touchmove', function(e) {
                if (!swiping) return;
                curX = e.touches[0].clientX - startX;
                if (opened) curX -= 72;
                if (curX > 0) curX = 0;
                if (curX < -90) curX = -90;
                item.style.transform = 'translateX(' + curX + 'px)';
            }, { passive: true });
            item.addEventListener('touchend', function() {
                swiping = false;
                item.style.transition = 'transform 0.25s ease';
                if (curX < -36) { item.style.transform = 'translateX(-72px)'; opened = true; }
                else { item.style.transform = 'translateX(0)'; opened = false; }
            });
        });
    },
    momentCloseNotifications: function() {
        var panel = $('mt-notifications-panel');
        if (panel) panel.classList.remove('show');
    },
    momentJumpToMoment: function(notifId, momentId) {
        app.momentCloseNotifications();
        var m = app._momentFind(momentId);
        if (!m) return;
        var el = document.querySelector('.mt-post[data-mid="' + momentId + '"]');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },

    _momentFind: function(id) { return app.moments.find(function(m) { return m.id === id; }); },

    momentDeletePost: function(mid) {
        var m = app._momentFind(mid); if (!m) return;
        app.showModal('删除朋友圈', '确定删除这条朋友圈吗？', '确定删除', function() {
            var idx = app.moments.indexOf(m);
            if (idx !== -1) app.moments.splice(idx, 1);
            app.saveAll();
            app.renderMoments();
        });
    },

    momentToggleLike: function(mid) {
        var m = app._momentFind(mid); if (!m) return;
        if (!m.likes) m.likes = [];
        var idx = -1;
        for (var i = 0; i < m.likes.length; i++) { if (m.likes[i].type === 'user') { idx = i; break; } }
        if (idx >= 0) m.likes.splice(idx, 1); else m.likes.push({ type: 'user', id: 'user', name: app.user.homeName || '我' });
        app.saveAll(); app.renderMoments();
    },

    momentShowCommentForm: function(mid) {
        var post = document.querySelector('#mt-feed-list .mt-post[data-mid="' + mid + '"]');
        if (!post) return;
        var form = post.querySelector('.mt-comment-form');
        form.classList.toggle('mt-show');
        if (form.classList.contains('mt-show')) form.querySelector('input').focus();
    },

    momentReplyTo: function(mid, cid) {
        var m = app._momentFind(mid); if (!m) return;
        var c = m.comments.find(function(x) { return x.id === cid; });
        var post = document.querySelector('#mt-feed-list .mt-post[data-mid="' + mid + '"]');
        if (!post) return;
        var form = post.querySelector('.mt-comment-form');
        form.classList.add('mt-show');
        var input = form.querySelector('input');
        input.placeholder = '回复 ' + (c ? c.authorName : '对方') + '……';
        input.dataset.replyTo = c ? c.authorName : '';
        input.dataset.replyId = cid;
        input.focus();
    },

    momentSendComment: function(el) {
        var form = el.closest('.mt-comment-form');
        var post = el.closest('.mt-post');
        if (!form || !post) return;
        var input = form.querySelector('input');
        var text = input.value.trim();
        if (!text) return;
        var mid = post.getAttribute('data-mid');
        var m = app._momentFind(mid);
        if (!m) return;
        if (!m.comments) m.comments = [];
        var replyToName = input.dataset.replyTo || '';
        var replyId = input.dataset.replyId || '';
        var comment = { id: 'c_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5), type: 'user', authorId: 'user', authorName: app.user.homeName || '我', replyToName: replyToName, replyId: replyId, text: text, ts: Date.now() };
        m.comments.push(comment);
        input.value = ''; input.dataset.replyTo = ''; input.dataset.replyId = ''; input.placeholder = '写下评论……';
        form.classList.remove('mt-show');
        app.saveAll(); app.renderMoments();
        // 角色有限自动互动（不递归、每角色每帖最多一次）
        app._momentAutoInteractScan(m, 'user_comment', comment);
    },

    momentOpenImageViewer: function(imageId) {
        var viewer = $('mt-image-viewer'), image = $('mt-image-viewer-img');
        if (!viewer || !image || !imageId) return;
        viewer.classList.add('mt-show');
        image.removeAttribute('src');
        app.imageDB.get(imageId).then(function(data) {
            if (data && viewer.classList.contains('mt-show')) image.src = data;
            else if (!data) app.showModal('图片暂时无法打开', '本地图片数据可能已丢失。', '知道啦');
        }).catch(function() { app.showModal('图片暂时无法打开', '读取本地图片失败，请稍后再试。', '知道啦'); });
    },

    momentCloseImageViewer: function() {
        var viewer = $('mt-image-viewer'), image = $('mt-image-viewer-img');
        if (viewer) viewer.classList.remove('mt-show');
        if (image) image.removeAttribute('src');
    },

    momentOpenComposer: function() {
        app._momentCompose = { personaId: null, visibility: { type: 'all', excludeRoleIds: [] }, images: [] };
        var items = app.personas.map(function(p) {
            return { key: p.id, label: p.name, sub: (p.desc || '').replace(/\n/g, ' ').substring(0, 30) };
        });
        app._momentSheet({
            title: '以哪个人设发布？',
            multi: false,
            items: items,
            onPick: function(key) {
                app._momentCompose.personaId = key;
                var p = app.personas.find(function(x) { return x.id === key; });
                var label = $('mt-opt-identity'); if (label) label.innerText = (p ? p.name : '我') + ' ›';
                var vis = $('mt-opt-visibility'); if (vis) vis.innerText = '公开 ›';
                var editor = $('mt-editor'); if (editor) editor.innerHTML = '';
                var preview = $('mt-image-preview'); if (preview) preview.innerHTML = '';
                var imageCount = $('mt-image-count'); if (imageCount) imageCount.innerText = '0/6　›';
                var imageInput = $('mt-image-input'); if (imageInput) imageInput.value = '';
                $('moments-composer').classList.add('mt-show');
                editor.onkeyup = editor.onmouseup = editor.oninput = app._momentRefreshFormatBtns;
                document.addEventListener('selectionchange', app._momentOnSelectionChange);
                setTimeout(function() { editor.focus(); app._momentRefreshFormatBtns(); }, 120);
            }
        });
    },

    momentPickIdentity: function() {
        if (!app._momentCompose) return;
        var items = app.personas.map(function(p) { return { key: p.id, label: p.name, checked: app._momentCompose.personaId === p.id }; });
        app._momentSheet({
            title: '选择发布身份',
            multi: false,
            items: items,
            onPick: function(key) {
                app._momentCompose.personaId = key;
                var p = app.personas.find(function(x) { return x.id === key; });
                var label = $('mt-opt-identity'); if (label) label.innerText = (p ? p.name : '我') + ' ›';
            }
        });
    },

    momentHandleImages: function(input) {
        if (!input) return;
        // 立即清空原 input，确保下一次选择同一张照片也会触发 change。
        var files = Array.prototype.slice.call(input.files || []);
        input.value = '';
        if (!app._momentCompose) return;
        if (app._momentImagePicking) return;
        var current = app._momentCompose.images || [];
        var room = 6 - current.length;
        if (room <= 0) { app.showModal('图片数量已满', '一条朋友圈最多添加 6 张图片。', '知道啦'); return; }
        files = files.slice(0, room);
        if (!files.length) return;
        app._momentImagePicking = true;
        var count = $('mt-image-count');
        if (count) count.innerText = '处理中…';
        function readAndCompress(file) {
            return new Promise(function(resolve) {
                if (!file || !file.type || file.type.indexOf('image/') !== 0) { resolve(null); return; }
                var reader = new FileReader();
                reader.onload = function() {
                    var img = new Image();
                    img.onload = function() {
                        try {
                            var maxSide = 1600, scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                            var canvas = document.createElement('canvas');
                            canvas.width = Math.max(1, Math.round(img.width * scale));
                            canvas.height = Math.max(1, Math.round(img.height * scale));
                            var ctx = canvas.getContext('2d');
                            if (!ctx) { resolve(null); return; }
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            resolve({ data: canvas.toDataURL('image/jpeg', 0.82), name: file.name || 'image.jpg' });
                        } catch(e) { resolve(null); }
                    };
                    img.onerror = function() { resolve(null); };
                    img.src = reader.result;
                };
                reader.onerror = function() { resolve(null); };
                try { reader.readAsDataURL(file); } catch(e) { resolve(null); }
            });
        }
        Promise.all(files.map(readAndCompress)).then(function(results) {
            if (!app._momentCompose) return;
            results.filter(Boolean).forEach(function(item) {
                if (app._momentCompose.images.length < 6) app._momentCompose.images.push(item);
            });
            if (!results.some(Boolean)) app.showModal('图片没有添加成功', '请换一张图片再试试。', '知道啦');
            app.momentRenderImagePreview();
        }).catch(function(err) {
            console.warn('朋友圈图片读取失败', err);
            app.showModal('图片没有添加成功', '请重新选择图片。', '知道啦');
        }).then(function() {
            // 无论成功或失败，都释放状态，避免下次选择卡在“处理中”。
            app._momentImagePicking = false;
            app.momentRenderImagePreview();
        });
    },

    momentRenderImagePreview: function() {
        var wrap = $('mt-image-preview'); if (!wrap) return;
        var images = app._momentCompose && app._momentCompose.images ? app._momentCompose.images : [];
        wrap.innerHTML = images.map(function(item, i) { return '<div class="mt-image-thumb"><img src="' + item.data + '" alt="朋友圈图片预览"><button type="button" class="mt-image-remove" aria-label="移除图片" onclick="app.momentRemoveImage(' + i + ')">×</button></div>'; }).join('');
        var count = $('mt-image-count'); if (count) count.innerText = images.length + '/6　›';
    },

    momentRemoveImage: function(index) {
        if (!app._momentCompose || !app._momentCompose.images) return;
        app._momentCompose.images.splice(index, 1); app.momentRenderImagePreview();
    },

    momentCloseComposer: function() {
        $('moments-composer').classList.remove('mt-show');
        var preview = $('mt-image-preview'); if (preview) preview.innerHTML = '';
        var editor = $('mt-editor'); if (editor) { editor.innerHTML = ''; editor.onkeyup = editor.onmouseup = editor.oninput = null; }
        document.removeEventListener('selectionchange', app._momentOnSelectionChange);
        document.querySelectorAll('#moments-composer .mt-tool').forEach(function(b) { b.classList.remove('active'); });
        app._momentCompose = null; app._momentSavedRange = null;
    },

    momentFormat: function(cmd) {
        var editor = $('mt-editor');
        var range = app._momentSavedRange;
        if (!range) {
            var sel0 = window.getSelection();
            if (sel0.rangeCount > 0) {
                var r0 = sel0.getRangeAt(0);
                if (editor === r0.commonAncestorContainer || editor.contains(r0.commonAncestorContainer)) range = r0;
            }
        }
        if (!range || range.collapsed) { range = document.createRange(); range.selectNodeContents(editor); }
        editor.focus();
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand(cmd, false, null);
        app._momentSaveSelection();
        app._momentRefreshFormatBtns();
    },
    _momentRefreshFormatBtns: function() {
        var editor = $('mt-editor');
        var sel = window.getSelection();
        var node = null;
        if (sel && sel.rangeCount > 0) {
            var r = sel.getRangeAt(0);
            node = r.commonAncestorContainer;
            if (node && node.nodeType === 3) node = node.parentElement;
        }
        if (!node && app._momentSavedRange) {
            var c = app._momentSavedRange.commonAncestorContainer;
            node = c.nodeType === 1 ? c : c.parentElement;
        }
        var map = { bold: { sel: '.mt-tool.bold', tag: 'b' }, italic: { sel: '.mt-tool.italic', tag: 'i' }, underline: { sel: '.mt-tool.underline', tag: 'u' } };
        for (var cmd in map) {
            var btn = document.querySelector('#moments-composer ' + map[cmd].sel);
            if (!btn) continue;
            var active = false;
            var el = node;
            while (el && el !== editor) {
                if (el.tagName && el.tagName.toLowerCase() === map[cmd].tag) { active = true; break; }
                el = el.parentElement;
            }
            if (active) btn.classList.add('active'); else btn.classList.remove('active');
        }
    },
    _momentOnSelectionChange: function() {
        var editor = $('mt-editor');
        if (!editor) return;
        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) app._momentSaveSelection();
    },
    _momentSaveSelection: function() {
        var sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            var range = sel.getRangeAt(0);
            var editor = $('mt-editor');
            if (editor && (editor === range.commonAncestorContainer || editor.contains(range.commonAncestorContainer))) {
                app._momentSavedRange = range.cloneRange();
            }
        }
    },
    _momentRestoreSelection: function() {
        if (app._momentSavedRange) {
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(app._momentSavedRange);
        }
    },
    momentInsertQuote: function() { var e = $('mt-editor'); e.focus(); document.execCommand('insertText', false, '「」'); },
    momentInsertEllipsis: function() { var e = $('mt-editor'); e.focus(); document.execCommand('insertText', false, '……'); },
    momentInsertTopic: function() { var e = $('mt-editor'); e.focus(); document.execCommand('insertText', false, '#话题# '); },
    momentInsertMention: function() {
        var roles = app.roles.filter(function(r) { return r.id !== 1; });
        if (roles.length === 0) { app.showModal('提示', '还没有可以 @ 的角色', '知道啦'); return; }
        var items = roles.map(function(r) {
            return { key: r.id, label: app._ceName(r), avatarType: 'role', avatarId: r.id };
        });
        app._momentSheet({
            title: '@ 谁',
            multi: false,
            items: items,
            onPick: function(key) {
                var r = app._momentRoleById(key);
                if (!r) return;
                var e = $('mt-editor'); e.focus();
                document.execCommand('insertText', false, '@' + app._ceName(r) + ' ');
            }
        });
    },

    momentOpenVisibility: function() {
        if (!app._momentCompose) return;
        var cur = app._momentCompose.visibility;
        app._momentSheet({
            title: '谁可以看',
            multi: false,
            items: [
                { key: 'all', label: '公开', checked: cur.type === 'all' },
                { key: 'exclude', label: '不给谁看（多选）', checked: cur.type === 'exclude' }
            ],
            onPick: function(key) {
                if (key === 'all') {
                    cur.type = 'all'; cur.excludeRoleIds = [];
                    var v = $('mt-opt-visibility'); if (v) v.innerText = '公开 ›';
                } else {
                    app._momentOpenExcludePicker();
                }
            }
        });
    },

    _momentOpenExcludePicker: function() {
        var cur = app._momentCompose.visibility;
        cur.type = 'exclude';
        var roles = app.roles.filter(function(r) { return r.id !== 1; });
        var items = roles.map(function(r) {
            return { key: r.id, label: app._ceName(r), avatarType: 'role', avatarId: r.id, checked: cur.excludeRoleIds.some(function(id) { return String(id) === String(r.id); }) };
        });
        app._momentSheet({
            title: '勾选不让谁看',
            multi: true,
            items: items,
            confirmText: '确定',
            onPick: function(keys) {
                cur.excludeRoleIds = keys;
                var v = $('mt-opt-visibility');
                if (v) v.innerText = (keys.length === 0 ? '公开' : '除了 ' + keys.map(function(id) { var r = app._momentRoleById(id); return r ? app._ceName(r) : ''; }).filter(Boolean).join('、')) + ' ›';
                if (keys.length === 0) cur.type = 'all';
            }
        });
    },

    momentPublish: function() {
        if (!app._momentCompose) { app.momentOpenComposer(); return; }
        if (!app._momentCompose.personaId) { app.showModal('提示', '请先选择发布身份', '知道啦'); return; }
        var editor = $('mt-editor');
        var rawHtml = editor.innerHTML.trim();
        var text = (editor.textContent || '').replace(/\u00a0/g, ' ').trim();
        var selectedImages = (app._momentCompose.images || []).slice();
        if (!text && selectedImages.length === 0) { editor.focus(); return; }
        var persona = app.personas.find(function(p) { return p.id === app._momentCompose.personaId; });
        var cleanHtml = app._momentDecorate(app._momentSanitizeHtml(rawHtml));
        var m = {
            id: 'm_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            authorType: 'user',
            authorId: 'user',
            authorName: app.user.homeName || '我',
            personaId: app._momentCompose.personaId,
            personaName: persona ? persona.name : '我',
            worldbookId: app.activeWorldbookId || 'wb_default',
            html: cleanHtml,
            text: text,
            imageIds: [],
            ts: Date.now(),
            visibility: { type: app._momentCompose.visibility.type, excludeRoleIds: app._momentCompose.visibility.excludeRoleIds.slice() },
            likes: [],
            comments: [],
            autoRoles: [],
            autoCommentCount: 0
        };
        var sendBtn = document.querySelector('.mt-composer-send');
        if (sendBtn && sendBtn.disabled) return;
        if (sendBtn) { sendBtn.disabled = true; sendBtn.innerText = '保存中'; }
        var imageWrites = selectedImages.map(function(item, index) {
            var imageId = 'moment_' + m.id + '_' + index + '_' + Date.now();
            return app.imageDB.save(imageId, item.data).then(function() { m.imageIds.push(imageId); });
        });
        Promise.all(imageWrites).then(function() {
            app.moments.push(m);
            app.saveAll();
            app.momentCloseComposer();
            app.renderMoments();
            var scroller = $('mt-scroller'); if (scroller) scroller.scrollTop = 0;
            app.showModal('发布成功', '朋友圈已发布', '知道啦');
            app._momentAutoInteractScan(m, 'user_new_post');
        }).catch(function(err) {
            console.warn('朋友圈图片保存失败', err);
            if (sendBtn) { sendBtn.disabled = false; sendBtn.innerText = '发表'; }
            app.showModal('图片暂时没保存成功', '请检查浏览器存储空间后重试，当前内容还在编辑页。', '知道啦');
        });
    },

    _momentSheet: function(opts) {
        app._momentSheetState = { multi: !!opts.multi, picked: {}, onPick: opts.onPick };
        $('mt-sheet-title').innerText = opts.title || '请选择';
        var list = $('mt-sheet-list');
        var html = '';
        opts.items.forEach(function(it) {
            if (it.checked) app._momentSheetState.picked[it.key] = true;
            var avatar = '';
            if (it.avatarType === 'role') {
                var role = app._momentRoleById(it.avatarId);
                avatar = '<span class="mt-sheet-avatar">' + (role ? app._momentAvatarInner('role', role.id, app._ceName(role)) : '') + '</span>';
            }
            var check = it.checked ? '<svg class="ui-icon ui-icon--compact" aria-hidden="true"><use href="#ui-check"></use></svg>' : '';
            html += '<div class="mt-sheet-item" data-key="' + app._momentEscape(it.key) + '">' + avatar +
                '<span class="mt-sheet-name">' + app._momentEscape(it.label) + (it.sub ? '<span style="display:block;font-size:10px;color:#8e9697;margin-top:2px;">' + app._momentEscape(it.sub) + '</span>' : '') + '</span>' +
                '<span class="mt-sheet-check">' + check + '</span></div>';
        });
        if (opts.items.length === 0) html = '<div style="text-align:center;color:#8e9697;padding:30px;font-size:12px;">暂无选项</div>';
        list.innerHTML = html;
        app._momentLoadAvatars(list);
        var confirmBtn = $('mt-sheet-confirm'), cancelBtn = $('mt-sheet-cancel');
        if (opts.multi) {
            confirmBtn.style.display = 'block';
            confirmBtn.innerText = opts.confirmText || '确定';
            cancelBtn.style.display = 'block';
        } else {
            confirmBtn.style.display = 'none';
            cancelBtn.style.display = 'none';
        }
        list.querySelectorAll('.mt-sheet-item').forEach(function(el) {
            el.onclick = function() {
                var key = el.getAttribute('data-key');
                if (app._momentSheetState.multi) {
                    var checkEl = el.querySelector('.mt-sheet-check');
                    if (app._momentSheetState.picked[key]) { delete app._momentSheetState.picked[key]; if (checkEl) checkEl.innerText = ''; }
                    else { app._momentSheetState.picked[key] = true; if (checkEl) checkEl.innerHTML = check; }
                } else {
                    app.momentCloseSheet();
                    if (app._momentSheetState && app._momentSheetState.onPick) app._momentSheetState.onPick(key);
                    app._momentSheetState = null;
                }
            };
        });
        confirmBtn.onclick = function() {
            if (!app._momentSheetState) return;
            var keys = Object.keys(app._momentSheetState.picked);
            var cb = app._momentSheetState.onPick;
            app.momentCloseSheet();
            app._momentSheetState = null;
            if (cb) cb(keys);
        };
        $('moments-sheet').classList.add('mt-show');
    },

    momentCloseSheet: function() { $('moments-sheet').classList.remove('mt-show'); },

    _momentAI: function(systemContent, userContent) {
        var cfg = app.config;
        return app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: systemContent }, { role: 'user', content: userContent }], temperature: 0.9 })
        }).then(function(r) { return r.json(); }).then(function(d) {
            return (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
        });
    },

    checkMomentsAutoPost: function() {
        if (!app.config.key) return;
        var now = app._ceNow(), today = app._ceLocalDayKey(now);
        var candidates = app.roles.filter(function(r) {
            if (r.isSystem || r.id === 1) return false;
            if (!app._momentMomentsEnabled(r)) return false;
            if (r.lastMomentCheckDate === today) return false;
            if (r.lastMomentPostTs) {
                var cooldownPassed = app._ceHasElapsedDays(r.lastMomentPostTs, app._ceGetBehaviorFrequency(r, 'proactiveMomentsMinDays'), now);
                if (cooldownPassed === false) return false;
            }
            return true;
        });
        // 串行处理，避免并发请求
        var chain = Promise.resolve();
        candidates.forEach(function(role) {
            chain = chain.then(function() { return app._momentAutoPostForRole(role); }).then(function() {
                return new Promise(function(resolve) { setTimeout(resolve, 400); });
            }).catch(function(e) { console.warn('朋友圈自动发帖异常', e); });
        });
    },

    _momentAutoPostForRole: function(role) {
        role.lastMomentCheckDate = app._ceLocalDayKey();
        app.saveAll();
        var context = app.getMemoryContext('pocket', role);
        var ltm = app._ceLongTermMemory(role).slice(-3).map(function(m) { return '· ' + (m.content || ''); }).join('\n');
        var now = new Date();
        var timeInfo = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + ['周日','周一','周二','周三','周四','周五','周六'][now.getDay()] + ' ' + now.getHours() + '点';
        var known = app.roles.filter(function(r) { return r.id !== 1 && r.id !== role.id && app._momentRolesKnow(role, r); });
        var knownText = known.length > 0 ? known.map(function(r) { return app._ceName(r); }).join('、') : '';
        var sys1 = '你是一个真实的人，正在过自己的生活，现在决定自己要不要发朋友圈。';
        var user1 = '你的资料：\n' + context +
            (ltm ? '\n你最近的经历：\n' + ltm : '') +
            '\n现在时间：' + timeInfo +
            '\n\n结合你的性格、心情、最近经历和当下时间，你此刻有没有发自内心想发朋友圈的理由？不爱表达、没什么可说就不发。只回答“想发”或“不发”，不要别的字。';
        return app._momentAI(sys1, user1).then(function(ans) {
            var t = (ans || '').replace(/\s/g, '');
            if (t.indexOf('想发') === -1 && t.indexOf('要发') === -1) return;
            var sys2 = '你现在要以' + app._ceName(role) + '的第一人称发一条朋友圈。你是在主动表达自己的生活，不是在回答任何人。';
            var user2 = '你的资料：\n' + context +
                (ltm ? '\n你最近的经历：\n' + ltm : '') +
                '\n现在时间：' + timeInfo +
                '\n\n硬性要求：\n1. 像真人随手发的朋友圈，可以很短（一两个字也行），可以无聊、吐槽、记一件小事、发一句废话\n2. 禁止 AI 腔和鸡汤：不许出现“美好的一天、记录一下生活、愿所有美好、元气满满、积极面对、生活需要仪式感、如期而至、岁月静好、充满希望”这类话\n3. 不要对用户说话、不要提问用户、不要描写“用户”，这是你自己的动态\n4. 不要括号动作描写，不要解释，不要前缀，直接输出正文\n5. 最多 60 字' +
                (knownText ? '\n6. 你只认识这些人，想提及时可以用 @名字：' + knownText : '\n6. 你目前没有认识的其他角色，不要输出 @') +
                (knownText ? '' : '，不要编造人名');
            return app._momentAI(sys2, user2).then(function(content) {
                var text = (content || '').trim().replace(/^["“]|["”]$/g, '');
                if (!text) return;
                text = text.substring(0, 120);
                // @ 资格校验：不认识的 @ 去掉 @ 符号
                text = text.replace(/@([^\s@，。！？、#]+)/g, function(all, nm) {
                    var target = known.find(function(r) { return app._ceName(r) === nm; });
                    return target ? all : nm;
                });
                var m = {
                    id: 'm_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                    authorType: 'role',
                    authorId: role.id,
                    authorName: app._ceName(role),
                    personaId: null,
                    worldbookId: app._ceWorldbookId(role) || role.activeWorldbook || 'wb_default',
                    html: '',
                    text: text,
                    ts: Date.now(),
                    visibility: { type: 'all', excludeRoleIds: [] },
                    likes: [],
                    comments: [],
                    autoRoles: [],
                    autoCommentCount: 0
                };
                app.moments.push(m);
                role.lastMomentPostTs = Date.now();
                app.saveAll();
                if (app.currentView === 'pocket' && app.pocketActiveTab === 'moments') app.renderMoments();
                // 角色发帖后：允许认识的角色有限互动（当前关系系统无记录时不会触发）
                app._momentAutoInteractScan(m, 'role_new_post');
            });
        });
    },

    _momentAutoInteractScan: function(m, trigger, userComment) {
        if (!app.config.key) return;
        if (!m) return;
        if (!m.autoRoles) m.autoRoles = [];
        if (!m.autoCommentCount) m.autoCommentCount = 0;
        if (m.autoCommentCount >= 3) return;
        var candidate = null, replyTarget = null;
        if (trigger === 'user_comment' && m.authorType === 'role') {
            // 楼主角色回复用户的评论
            candidate = app._momentRoleById(m.authorId);
            if (!candidate || !app._momentMomentsEnabled(candidate)) return;
            if (m.autoRoles.some(function(id) { return String(id) === String(candidate.id); })) return;
            replyTarget = userComment;
        } else {
            var pool = app.roles.filter(function(r) {
                if (r.isSystem || r.id === 1) return false;
                if (!app._momentMomentsEnabled(r)) return false;
                if (m.autoRoles.some(function(id) { return String(id) === String(r.id); })) return false;
                if (String(m.authorId) === String(r.id)) return false;
                return app._momentRoleCanSee(r, m);
            });
            if (pool.length === 0) return;
            candidate = pool[0];
        }
        m.autoRoles.push(candidate.id);
        m.autoCommentCount += 1;
        var context = app.getMemoryContext('pocket', candidate);
        var task;
        if (m.authorType === 'user') {
            task = '你看到一条朋友圈。\n发布者身份设定：' + app._momentEscape(m.personaName || '用户') +
                '\n朋友圈内容：' + (m.text || '') +
                (replyTarget ? '\n有用户评论：' + replyTarget.text + '\n你要回复这条评论' : '\n你想随手评论一句') +
                '\n\n要求：一句话、很短（不超过24字），像真人随手写的，不要客套夸夸，不要鸡汤，不要连环提问。只输出评论内容。';
        } else {
            var author = app._momentRoleById(m.authorId);
            task = '你看到 ' + (author ? app._ceName(author) : '朋友') + ' 的朋友圈。\n内容：' + (m.text || '') +
                (replyTarget ? '\n' + (replyTarget.authorName || '有人') + '评论：' + replyTarget.text + '\n你要回复 TA' : '\n你想随手评论一句') +
                '\n\n要求：一句话、很短（不超过24字），符合你的性格和你们的关系，像真人随手写的。只输出评论内容。';
        }
        app._momentAI('你是' + app._ceName(candidate) + '，正在刷朋友圈。', context + '\n\n' + task).then(function(text) {
            var t = (text || '').trim().replace(/^["“]|["”]$/g, '');
            if (!t) { m.autoRoles.pop(); m.autoCommentCount -= 1; app.saveAll(); return; }
            t = t.substring(0, 60);
            setTimeout(function() {
                if (!m.comments) m.comments = [];
                m.comments.push({
                    id: 'c_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
                    type: 'role', authorId: candidate.id, authorName: app._ceName(candidate),
                    replyToName: replyTarget ? replyTarget.authorName : '',
                    replyId: replyTarget ? replyTarget.id : '',
                    text: t, ts: Date.now()
                });
                app._momentAddNotification('comment', candidate, m, t);
                app.saveAll();
                if (app.currentView === 'pocket' && app.pocketActiveTab === 'moments') app.renderMoments();
            }, 5000);
        }).catch(function(e) { console.warn('朋友圈自动评论失败', e); });
    },

    caCurrentRoleId: null,
    caCurrentLayer: 'hall',
    caEditorField: null,
    caPickerType: null,

    caInit: function() {
        // 从聊天点头像进来的，保持detail层，不重置；但用完立即清空标记
        if (this.caReturnTo === 'chat') {
            this.caReturnTo = null;
            return;
        }
        this.caCurrentLayer = 'hall';
        this.caCurrentRoleId = null;
        $('ca-layer-hall').style.display = 'block';
        $('ca-layer-profile').style.display = 'none';
        $('ca-layer-detail').style.display = 'none';
        $('ca-nav-title').innerText = '角色档案';
        $('ca-search-input').value = '';
        this.caRenderHall();
    },

    caRenderHall: function() {
        var list = $('ca-card-list');
        if (!list) return;
        var keyword = ($('ca-search-input').value || '').trim().toLowerCase();
        var chars = (app.characterEngine && app.characterEngine.characters && app.characterEngine.characters.length > 0) ? app.characterEngine.characters : (app.roles || []).map(function(r) { return { id: r.id, profile: { name: r.name, avatar: r.avatar || '', intro: '' }, personality: { raw: r.prompt || '' }, isSystem: r.isSystem }; });
        var filtered = chars.filter(function(c) {
            if (!c || !c.profile) return false;
            if (c.isSystem === true) return false;
            if (c.profile && c.profile.name === '手机小助手') return false;
            var name = (c.profile.name || '').toLowerCase();
            return !keyword || name.indexOf(keyword) !== -1;
        });
        if (filtered.length === 0) {
            list.innerHTML = '<div class="ca-empty">还没有角色档案</div>';
            return;
        }
        var html = '';
        for (var i = 0; i < filtered.length; i++) {
            var c = filtered[i];
            var p = c.profile || {};
            var avatarStyle = '';
            if (p.avatar && String(p.avatar).indexOf('img_') === 0) {
                avatarStyle = '';
            } else if (p.avatar && String(p.avatar).indexOf('data:') === 0) {
                avatarStyle = 'background-image:url(' + p.avatar + ');';
            }
            var desc = p.intro || (c.personality && c.personality.raw ? c.personality.raw.substring(0, 50) + '...' : '');
            var roma = (p.name || '').toUpperCase().replace(/\s/g, '');
            html += '<div class="ca-card-item" onclick="app._caCardTap(\'' + escJs(c.id) + '\')" ontouchstart="app._caCardTouchStart(event,\'' + escJs(c.id) + '\')" ontouchend="app._caCardTouchEnd()" ontouchmove="app._caCardTouchEnd()" onmousedown="app._caCardMouseStart(\'' + escJs(c.id) + '\')" onmouseup="app._caCardMouseEnd()" onmouseleave="app._caCardMouseEnd()">' +
                '<div class="ca-card-avatar" style="' + avatarStyle + '" data-ca-avatar="' + (p.avatar || '') + '">' + esc((p.avatar ? '' : (p.name || '?').charAt(0))) + '</div>' +
                '<div class="ca-card-info">' +
                '<div class="ca-card-name">' + this._momentEscape(p.name || '未命名') + '</div>' +
                '<div class="ca-card-roma">' + esc(roma) + '</div>' +
                '<div class="ca-card-desc">' + this._momentEscape(desc) + '</div>' +
                '</div></div>';
        }
        list.innerHTML = html;
        this.caLoadListAvatars();
    },

    _caCardTouchStart: function(e, roleId) {
        var self = this;
        this._caCardLongPressed = false;
        clearTimeout(this._caCardPressTimer);
        this._caCardPressTimer = setTimeout(function() {
            self._caCardLongPressed = true;
            self.caDeleteCharacter(roleId);
        }, 600);
    },
    _caCardTouchEnd: function() {
        clearTimeout(this._caCardPressTimer);
    },
    _caCardMouseStart: function(roleId) {
        var self = this;
        this._caCardLongPressed = false;
        clearTimeout(this._caCardPressTimer);
        this._caCardPressTimer = setTimeout(function() {
            self._caCardLongPressed = true;
            self.caDeleteCharacter(roleId);
        }, 600);
    },
    _caCardMouseEnd: function() {
        clearTimeout(this._caCardPressTimer);
    },
    _caCardTap: function(roleId) {
        if (this._caCardLongPressed) { this._caCardLongPressed = false; return; }
        this.caOpenProfile(roleId);
    },
    caDeleteCharacter: function(roleId) {
        var self = this;
        var c = this._ceGetCharacter(roleId);
        var name = (c && c.profile && c.profile.name) ? c.profile.name : '该角色';
        app.showModal('删除角色', '确定彻底删除角色「' + name + '」吗？\n\n将永久清除：\n• 角色档案与人设\n• 全部聊天记录\n• 瞬息故事\n• 其他角色关系里与TA的记录\n\n此操作不可恢复', '删除', function() {
            if (app.characterEngine && Array.isArray(app.characterEngine.characters)) {
                app.characterEngine.characters.forEach(function(ch) {
                    if (Array.isArray(ch.relationships) && ch.relationships.some(function(r) { return String(r.targetCharacterId) === String(roleId); })) {
                        ch.relationships = ch.relationships.filter(function(r) { return String(r.targetCharacterId) !== String(roleId); });
                    }
                });
                app.characterEngine.characters = app.characterEngine.characters.filter(function(ch) { return String(ch.id) !== String(roleId); });
                app._ceSaveEngine();
            }
            app.roles = (app.roles || []).filter(function(r) { return String(r.id) !== String(roleId); });
            if (app.chats && app.chats[roleId]) delete app.chats[roleId];
            if (app.tracesData) {
                delete app.tracesData['role_' + roleId];
                delete app.tracesData[roleId];
            }
            app.saveAll();
            self.caRenderHall();
            app.showModal('已删除', '角色「' + name + '」已彻底删除', '确定');
        });
    },

    caLoadListAvatars: function() {
        var items = document.querySelectorAll('#ca-card-list .ca-card-avatar');
        items.forEach(function(el) {
            var imgId = el.getAttribute('data-ca-avatar');
            if (imgId && String(imgId).indexOf('img_') === 0) {
                app.imageDB.get(imgId).then(function(data) {
                    if (data) { el.style.backgroundImage = 'url(' + data + ')'; el.innerText = ''; }
                }).catch(function() {});
            }
        });
    },

    caOpenProfile: function(roleId) {
        this.caCurrentRoleId = roleId;
        this.caCurrentLayer = 'profile';
        $('ca-layer-hall').style.display = 'none';
        $('ca-layer-profile').style.display = 'block';
        $('ca-layer-detail').style.display = 'none';
        var c = this._ceGetCharacter(roleId);
        $('ca-nav-title').innerText = c && c.profile ? (c.profile.name || '角色') : '角色';
        this.caRenderProfile();
        $('ca-layer-profile').scrollTop = 0;
    },

    caRenderProfile: function() {
        var c = this._ceGetCharacter(this.caCurrentRoleId);
        if (!c) return;
        var p = c.profile || {};
        var basic = this.caGetBasicInfo(c);
        // 头像
        var avatarEl = $('ca-avatar');
        avatarEl.setAttribute('data-ca-avatar', p.avatar || '');
        if (p.avatar && String(p.avatar).indexOf('data:') === 0) {
            avatarEl.style.backgroundImage = 'url(' + p.avatar + ')';
            avatarEl.innerText = '';
        } else if (p.avatar && String(p.avatar).indexOf('img_') === 0) {
            avatarEl.style.backgroundImage = '';
            avatarEl.innerText = '';
            app.imageDB.get(p.avatar).then(function(data) {
                if (data) { avatarEl.style.backgroundImage = 'url(' + data + ')'; }
            }).catch(function() {});
        } else {
            avatarEl.style.backgroundImage = '';
            avatarEl.innerText = (p.name || '?').charAt(0);
        }
        // 名字和罗马音
        $('ca-name').innerText = (p.realName && String(p.realName).trim()) || p.name || '未命名';
        $('ca-roma').innerText = ((p.realName && String(p.realName).trim()) || p.name || '').toUpperCase().replace(/\s/g, '');
        // 基本资料
        $('ca-age').innerText = basic.age || '—';
        $('ca-gender').innerText = basic.gender || '—';
        $('ca-height').innerText = basic.height || '—';
        $('ca-mbti').innerText = basic.mbti || '—';
        // 签名
        $('ca-signature').innerText = p.intro || '点击添加签名';
        // 人设
        $('ca-personality-panel').innerText = (c.personality && c.personality.raw) || '暂无人设，点击编辑';
        // 说话风格
        if (!c.speechStyle || typeof c.speechStyle !== 'object') c.speechStyle = { raw: '' };
        $('ca-speech-style-panel').innerText = (c.speechStyle.raw && c.speechStyle.raw.trim()) ? c.speechStyle.raw : '点击编辑：怎么称呼你、口头禅、句式长短、语气、标点习惯、2-3句样例台词…';
        // 世界书
        var wbId = (c.worldview && c.worldview.worldbookId) || 'wb_default';
        var wb = app.worldbooks.find(function(w) { return w.id === wbId; });
        $('ca-worldbook').innerText = wb ? wb.name : '默认世界观';
        // 用户人设
        var personaId = (c.userPersona && c.userPersona.personaId) || app.activePersonaId || 'preset_default_persona';
        var persona = app.personas.find(function(pp) { return pp.id === personaId; });
        $('ca-persona').innerText = persona ? persona.name : '默认';
        // 关系
        $('ca-relationship').innerText = (c.userPersona && c.userPersona.relationshipToCharacter) || '—';
        // 横向滑动指示器
        var gallery = $('ca-gallery');
        if (gallery) {
            gallery.onscroll = function() {
                var dots = document.querySelectorAll('#ca-gallery-dots .ca-dot');
                var idx = Math.round(gallery.scrollLeft / gallery.clientWidth);
                dots.forEach(function(d, i) { d.classList.toggle('active', i === idx); });
            };
        }
        this.caUpdateFriendBtn();
    },

    caGetBasicInfo: function(c) {
        if (!c || !c.profile) return {};
        var bi = c.profile.basicInfo;
        if (typeof bi === 'string') {
            try { bi = JSON.parse(bi); } catch(e) { bi = {}; }
        }
        return bi || {};
    },

    caNavBack: function() {
        if (this.caCurrentLayer === 'detail') {
            // 从聊天点进来的，直接返回聊天
            if (this.caReturnTo === 'chat') {
                this.caReturnTo = null;
                var cav = document.getElementById('character-archive-view');
                if (cav) cav.classList.remove('active');
                $('ca-layer-detail').style.display = 'none';
                app.navigateTo('chat-detail-view');
                return;
            }
            this.caCurrentLayer = 'profile';
            $('ca-layer-detail').style.display = 'none';
            $('ca-layer-profile').style.display = 'block';
            var c = this._ceGetCharacter(this.caCurrentRoleId);
            $('ca-nav-title').innerText = c && c.profile ? (c.profile.name || '角色') : '角色';
        } else if (this.caCurrentLayer === 'profile') {
            this.caReturnTo = null;
            this.caInit();
        } else {
            this.caReturnTo = null;
            app.navigateTo('home');
        }
    },

    caChangeAvatar: function() {
        window._pendingFileTarget = 'caAvatar';
        var fi = $('file-input');
        fi.value = '';
        fi.click();
    },

    caOpenEditor: function(field) {
        this.caEditorField = field;
        var c = this._ceGetCharacter(this.caCurrentRoleId);
        if (!c) return;
        var val = '';
        var _ph = $('ca-editor-textarea');
        if (_ph) _ph.placeholder = '在此输入数据...';
        if (field === 'name') { val = c.profile ? (c.profile.realName || c.profile.name || '') : ''; if (_ph) _ph.placeholder = '角色的真名（必填）。加好友时填的昵称不会改到这里。'; }
        else if (field === 'signature') { val = c.profile ? (c.profile.intro || '') : ''; if (_ph) _ph.placeholder = '一句他的个性签名/自我介绍，会显示在资料页。'; }
        else if (field === 'personality') {
            val = c.personality ? (c.personality.raw || '') : '';
            if (_ph) _ph.placeholder = '按下面的格式写，没写的小节留空即可。标签原样使用，写错就读不到。\n\n【外貌】\n只写看得见的：性别、年龄、身高、发型、脸型五官、体型、常穿的衣服、气质。60-80字，不写性格。\n\n【核心】\n性格底色 + 职业或身份，以及他为什么会变成现在这样。300字内。只写结论，具体事件放「角色经历」。\n\n【日常】\n他日常的相处方式：怎么开口、多久回复、怎么表现关心、习惯性的小动作、平时爱聊什么、什么时候主动找你。不写城市和地理。\n\n【XP】\n亲密相关的偏好、边界与不喜欢的事。没写就不启用。'
        }
        else if (field === 'speechStyle') {
            if (!c.speechStyle) c.speechStyle = { raw: '' };
            if (_ph) _ph.placeholder = '填写他“怎么说话”（建议分行写）：\n· 怎么称呼你：\n· 怎么称呼自己：\n· 口头禅/常说的话：\n· 句式习惯：短句还是长句、反问、省略号等\n· 语气基调：冷淡/温柔/毒舌…\n· 标点与用词习惯：\n· 绝对不会说的话/禁忌：\n· 样例台词2-3句（最像他的原话）：';
            val = c.speechStyle.raw || '';
        }
        else if (field === 'relationship') {
            val = c.userPersona ? (c.userPersona.relationshipToCharacter || '') : '';
            if (_ph) _ph.placeholder = '建议分行写：\n【当前关系】\n【怎么认识】\n【关系基调】\n【互动边界】';
        }
        else if (field === 'age' || field === 'gender' || field === 'height' || field === 'mbti') {
            var basic = this.caGetBasicInfo(c);
            val = basic[field] || '';
            if (_ph) _ph.placeholder = '填写这一项即可（如年龄、性别、身高、MBTI）';
        }
        $('ca-editor-textarea').value = val;
        $('ca-editor-overlay').classList.add('show');
    },

    caSaveEditor: function() {
        var val = $('ca-editor-textarea').value.trim();
        var field = this.caEditorField;
        if (!field || !this.caCurrentRoleId) { this.caCloseEditor(); return; }
        var roleId = this.caCurrentRoleId;
        if (field === 'name') {
            this._ceWriteCharacter(roleId, function(ch) {
                var oldReal = ch.profile.realName || '';
                var wasSame = !ch.profile.name || ch.profile.name === oldReal;
                ch.profile.realName = val;
                if (wasSame) ch.profile.name = val;
            });
        } else if (field === 'signature') {
            this._ceWriteCharacter(roleId, function(ch) { ch.profile.intro = val; });
        } else if (field === 'personality') {
            this._ceWriteCharacter(roleId, function(ch) { ch.personality.raw = val; });
        } else if (field === 'speechStyle') {
            this._ceWriteCharacter(roleId, function(ch) { if (!ch.speechStyle) ch.speechStyle = { raw: '' }; ch.speechStyle.raw = val; });
        } else if (field === 'relationship') {
            this._ceWriteCharacter(roleId, function(ch) { ch.userPersona.relationshipToCharacter = val; });
        } else if (field === 'age' || field === 'gender' || field === 'height' || field === 'mbti') {
            this._ceWriteCharacter(roleId, function(ch) {
                var bi = ch.profile.basicInfo;
                if (typeof bi === 'string') { try { bi = JSON.parse(bi); } catch(e) { bi = {}; } }
                if (!bi || typeof bi !== 'object') bi = {};
                bi[field] = val;
                ch.profile.basicInfo = bi;
            });
        }
        this.caCloseEditor();
        this.caRenderProfile();
        this.caRenderHall();
    },

    caCloseEditor: function() {
        $('ca-editor-overlay').classList.remove('show');
        this.caEditorField = null;
    },

    caOpenPicker: function(type) {
        this.caPickerType = type;
        var c = this._ceGetCharacter(this.caCurrentRoleId);
        if (!c) return;
        var items = [];
        var currentVal = '';
        if (type === 'gender') {
            items = ['Male', 'Female', 'Non-binary', 'Classified'];
            var basic = this.caGetBasicInfo(c);
            currentVal = basic.gender || '';
        } else if (type === 'worldbook') {
            items = app.worldbooks.map(function(w) { return w.name; });
            var wbId = (c.worldview && c.worldview.worldbookId) || 'wb_default';
            var wb = app.worldbooks.find(function(w) { return w.id === wbId; });
            currentVal = wb ? wb.name : '';
        } else if (type === 'persona') {
            items = app.personas.map(function(p) { return p.name; });
            var personaId = (c.userPersona && c.userPersona.personaId) || app.activePersonaId || 'preset_default_persona';
            var persona = app.personas.find(function(p) { return p.id === personaId; });
            currentVal = persona ? persona.name : '';
        }
        $('ca-picker-title').innerText = type.toUpperCase();
        var wheel = $('ca-picker-wheel');
        wheel.innerHTML = '';
        items.forEach(function(opt) {
            var div = document.createElement('div');
            div.className = 'ca-picker-wheel-item';
            div.innerText = opt;
            wheel.appendChild(div);
        });
        $('ca-picker-overlay').classList.add('show');
        var self = this;
        setTimeout(function() {
            var idx = items.indexOf(currentVal);
            wheel.scrollTop = idx !== -1 ? idx * 40 : 0;
            self.caUpdateWheelSelection();
        }, 50);
        wheel.onscroll = function() { self.caUpdateWheelSelection(); };
    },

    caUpdateWheelSelection: function() {
        var wheel = $('ca-picker-wheel');
        var items = wheel.querySelectorAll('.ca-picker-wheel-item');
        var idx = Math.round(wheel.scrollTop / 40);
        items.forEach(function(item, i) { item.classList.toggle('selected', i === idx); });
    },

    caConfirmPicker: function() {
        var selected = document.querySelector('#ca-picker-wheel .ca-picker-wheel-item.selected');
        if (!selected || !this.caCurrentRoleId) { this.caClosePicker(); return; }
        var val = selected.innerText;
        var type = this.caPickerType;
        var roleId = this.caCurrentRoleId;
        if (type === 'gender') {
            this._ceWriteCharacter(roleId, function(ch) {
                var bi = ch.profile.basicInfo;
                if (typeof bi === 'string') { try { bi = JSON.parse(bi); } catch(e) { bi = {}; } }
                if (!bi || typeof bi !== 'object') bi = {};
                bi.gender = val;
                ch.profile.basicInfo = bi;
            });
        } else if (type === 'worldbook') {
            var wb = app.worldbooks.find(function(w) { return w.name === val; });
            if (wb) {
                this._ceWriteCharacter(roleId, function(ch) { ch.worldview.worldbookId = wb.id; });
            }
        } else if (type === 'persona') {
            var persona = app.personas.find(function(p) { return p.name === val; });
            if (persona) {
                this._ceWriteCharacter(roleId, function(ch) { ch.userPersona.personaId = persona.id; });
            }
        }
        this.caClosePicker();
        this.caRenderProfile();
    },

    caClosePicker: function() {
        $('ca-picker-overlay').classList.remove('show');
        this.caPickerType = null;
    },

    caOpenDetail: function(type, title) {
        this.caCurrentLayer = 'detail';
        this.caCurrentDetailType = type;
        $('ca-layer-profile').style.display = 'none';
        $('ca-layer-detail').style.display = 'block';
        $('ca-nav-title').innerText = title;
        $('ca-detail-eng').innerText = type.toUpperCase();
        $('ca-detail-title').innerText = title;
        var addBtn = $('ca-detail-add-btn');
        if (addBtn) {
            addBtn.style.display = (type === 'relations' || type === 'history') ? 'flex' : 'none';
            addBtn.onclick = function() {
                if (type === 'history') app.caOpenExperienceEditor(null);
                else if (type === 'relations') app.caOpenRelationEditor();
            };
        }
        var c = this._ceGetCharacter(this.caCurrentRoleId);
        if (!c) return;
        var html = '';
        if (type === 'history') {
            var memories = app._caMemoryList(c);
            if (memories.length === 0) html = '<div class="ca-empty">暂无记忆，点右上角 + 手动添加</div>';
            else {
                var groups = [
                    { key:'shared', title:'共同经历', eng:'SHARED MEMORIES' },
                    { key:'promise', title:'约定与目标', eng:'PROMISES & GOALS' },
                    { key:'about', title:'关于你', eng:'ABOUT YOU' }
                ];
                groups.forEach(function(group) {
                    var items = memories.map(function(m, index) { return { memory:m, index:index }; }).filter(function(entry) {
                        return app._caMemoryGroup(entry.memory) === group.key;
                    });
                    if (!items.length) return;
                    html += '<div style="margin:16px 0 9px;"><div style="font-size:10px;letter-spacing:.14em;color:var(--text-sub);">' + group.eng + '</div><div style="font-size:16px;color:var(--text-main);margin-top:3px;">' + group.title + '</div></div>';
                    items.forEach(function(entry) {
                        var exp = entry.memory, i = entry.index;
                        var review = exp.reviewStatus === 'pending_add' ? '待审核 · 新增' : (exp.reviewStatus === 'pending_update' ? '待审核 · 修改' : (exp.reviewStatus === 'pending_delete' ? '待审核 · 删除' : ''));
                        var shownText = exp.reviewStatus === 'pending_update' ? (exp.pendingContent || exp.content || '') : (exp.content || '');
                        var originalHtml = exp.reviewStatus === 'pending_update' ? '<div style="margin-top:8px;font-size:12px;color:var(--text-sub);line-height:1.5;">原记忆：' + app._momentEscape(exp.content || '') + '</div>' : '';
                        var sourceText = exp.source === 'ai_organizer' ? 'AI 整理' : (exp.source === 'manual' ? '手动添加' : '自动记录');
                        var protectedText = app._ceMemoryIsProtected(exp) ? ' · 已保护' : '';
                        var reviewHtml = review ? '<span style="color:var(--accent);">' + review + '</span> · ' : '';
                        html += '<div class="ca-detail-card"><div class="ca-detail-card-header"><span class="ca-detail-card-tag">' + app._caMemoryCategoryLabel(exp) + ' / ' + (i+1) + '</span><span class="ca-detail-card-date">' + app._caMemoryDate(exp) + '</span></div>' +
                            '<div class="ca-detail-card-body ca-clamp" onclick="app.caOpenExperienceEditor(' + i + ')" title="点击编辑">' + app._momentEscape(shownText) + '</div>' + originalHtml +
                            '<div style="margin-top:8px;font-size:11px;color:var(--text-sub);">' + reviewHtml + sourceText + protectedText + '</div>' +
                            '<div class="ca-detail-card-actions"><span class="ca-detail-card-action" onclick="app.caOpenExperienceEditor(' + i + ')">编辑</span><span class="ca-detail-card-action ca-danger" onclick="app.caDeleteExperience(' + i + ')">删除</span></div></div>';
                    });
                });
            }
        } else if (type === 'relations') {
            var rels = Array.isArray(c.relationships) ? c.relationships : [];
            if (rels.length === 0) html = '<div class="ca-empty">暂无关系记录</div>';
            else {
                var self = this;
                rels.forEach(function(r, i) {
                    var targetName = r.targetCharacterId ? self._ceName(r.targetCharacterId) : (r.targetName || r.name || '?');
                    var relText = r.relationText || r.relation || '';
                    var noteHtml = r.note ? '<div class="ca-relation-note">' + app._momentEscape(r.note) + '</div>' : '';
                    html += '<div class="ca-relation-card" onclick="app.caEditRelation(' + i + ')">' +
                        '<div class="ca-relation-name">' + app._momentEscape(targetName) + '</div>' +
                        '<div class="ca-relation-text">' + app._momentEscape(relText) + '</div>' +
                        noteHtml +
                        '</div>';
                });
            }
        } else if (type === 'state') {
            var st = c.state || {};
            html = '<div class="ca-state-block"><div class="ca-state-label">心情</div><div class="ca-state-mood">' + app._momentEscape(st.mood || '—') + '</div></div>';
            html += '<div class="ca-state-block"><div class="ca-state-label">状态</div><div class="ca-state-text">' + app._momentEscape(st.concern || '—') + '</div></div>';
            html += '<div class="ca-state-block"><div class="ca-state-label">内心独白</div><div class="ca-state-text ca-state-monologue">' + app._momentEscape(st.innerThought || '—') + '</div></div>';
        } else if (type === 'mood') {
            var mh = Array.isArray(c.moodHistory) ? c.moodHistory : [];
            if (mh.length === 0) html = '<div class="ca-empty">暂无心情变化记录</div>';
            else {
                html += '<div class="ca-mood-timeline">';
                mh.slice().reverse().forEach(function(m, i) {
                    var prevMood = (m.previousState && m.previousState.mood) ? m.previousState.mood : '—';
                    var newMood = m.mood || '—';
                    var timeStr = '';
                    if (m.time) {
                        var d = new Date(m.time);
                        timeStr = d.getFullYear() + '.' + String(d.getMonth()+1).padStart(2,'0') + '.' + String(d.getDate()).padStart(2,'0');
                    }
                    html += '<div class="ca-mood-item">';
                    html += '<div class="ca-mood-time">' + timeStr + '</div>';
                    html += '<div class="ca-mood-card">';
                    html += '<div class="ca-mood-change">' + app._momentEscape(prevMood) + ' → ' + app._momentEscape(newMood) + '</div>';
                    if (m.reason) html += '<div class="ca-mood-reason">' + app._momentEscape(m.reason) + '</div>';
                    html += '</div></div>';
                });
                html += '</div>';
            }
        }
        else if (type === 'behavior') {
            var behaviorRole = app.roles.find(function(r) { return String(r.id) === String(app.caCurrentRoleId); });
            var behaviorRows = [
                { key:'proactiveMessage', title:'主动发消息', desc:'保留闲置判断、每日去重和避免多角色同时打扰的规则。', frequency:'proactiveMessageMinDays', frequencyLabel:'闲置触发门槛', frequencyDesc:'距离上次聊天达到这个天数后，才允许进入主动问候判断；仍保留每天最多问候一次的限制。' },
                { key:'proactiveMoments', title:'主动发朋友圈', desc:'角色仍会自行判断有没有值得分享的内容，不会到时间就强制发帖。', frequency:'proactiveMomentsMinDays', frequencyLabel:'发帖最低间隔', frequencyDesc:'只调整两次实际发帖之间的冷却时间。' },
                { key:'proactiveLetters', title:'主动来信', desc:'保留原有聊天数量门槛、情绪评估和待发送机制。', frequency:'proactiveLettersMinDays', frequencyLabel:'来信最低间隔', frequencyDesc:'冷却结束不代表一定来信，原有触发条件仍然有效。' },
                { key:'autoLifeUpdate', title:'生活事件', desc:'保留每日检查与生成后记录；间隔设置只限制多久可以再生成。', frequency:'autoLifeUpdateMinDays', frequencyLabel:'事件最低间隔', frequencyDesc:'默认 1 天，避免改变原有每日更新的行为。' },
                { key:'proactivePhoneCall', title:'主动打电话', desc:'角色会结合近期聊天和当前状态判断是否值得来电，不会只因间隔到了就强行打电话。', frequency:'proactivePhoneCallMinDays', frequencyLabel:'来电最低间隔', frequencyDesc:'默认 1 天；已接通的主动来电按此间隔冷却，拒接或超时只短暂抑制重复来电。' }
            ];
            html = '<div class="ca-detail-card"><div class="ca-detail-card-body">开关决定是否允许；滑块只调整最低间隔。角色的自主判断、原有触发条件和防重复记录仍然生效。</div></div>';
            behaviorRows.forEach(function(row) {
                var enabled = app._ceGetBehaviorValue(behaviorRole, row.key);
                var days = app._ceGetBehaviorFrequency(behaviorRole, row.frequency);
                html += '<div class="ca-detail-card" style="margin-top:10px;">' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">' +
                    '<div style="min-width:0;flex:1;"><div style="font-size:15px;color:var(--text-main);font-weight:500;letter-spacing:.01em;">' + row.title + '</div><div style="font-size:12px;color:var(--text-sub);margin-top:5px;line-height:1.55;">' + row.desc + '</div></div>' +
                    '<label class="ui-switch ca-behavior-switch"><input type="checkbox" role="switch" aria-label="' + row.title + '" ' + (enabled ? 'checked' : '') + ' onchange="app.setRoleBehaviorEnabled(&quot;' + row.key + '&quot;,this.checked)"><span class="ui-switch-track ca-behavior-track"><span class="ui-switch-thumb ca-behavior-thumb"></span></span></label>' +
                    '</div>' +
                    '<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border-light);' + (!enabled ? 'opacity:.56;' : '') + '">' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;"><div style="font-size:12px;color:var(--text-sub);">' + row.frequencyLabel + '</div><div id="ca-frequency-value-' + row.frequency + '" style="font-size:14px;font-weight:600;color:var(--text-main);font-variant-numeric:tabular-nums;">' + days + ' 天</div></div>' +
                    '<input class="ca-behavior-frequency" type="range" min="1" max="14" step="1" value="' + days + '" aria-label="' + row.title + row.frequencyLabel + '" oninput="app.updateRoleBehaviorFrequencyPreview(&quot;' + row.frequency + '&quot;,this.value)" onchange="app.saveRoleBehaviorFrequency(&quot;' + row.frequency + '&quot;,this.value)">' +
                    '<div class="ca-frequency-scale"><span>1 天</span><span>7 天</span><span>14 天</span></div>' +
                    '<div style="font-size:11px;color:var(--text-sub);line-height:1.5;margin-top:6px;">' + row.frequencyDesc + '</div>' +
                    '</div></div>';
            });
            var phoneIntensity = app._ceGetPhoneCallIntensity(behaviorRole);
            html += '<div class="ca-detail-card" style="margin-top:10px;"><div style="font-size:15px;color:var(--text-main);font-weight:500;">主动来电程度</div><div style="font-size:12px;color:var(--text-sub);margin-top:5px;line-height:1.5;">只影响角色在判断确实有理由打电话之后的主动程度，不会绕过情境判断。</div><select onchange="app.setRolePhoneCallIntensity(this.value)" style="margin-top:12px;width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--border-light);background:var(--bg-input);color:var(--text-main);font-size:14px;"><option value="low" ' + (phoneIntensity === 'low' ? 'selected' : '') + '>低 · 比较克制</option><option value="medium" ' + (phoneIntensity === 'medium' ? 'selected' : '') + '>中 · 适度主动</option><option value="high" ' + (phoneIntensity === 'high' ? 'selected' : '') + '>高 · 更愿意主动</option></select></div>';
        }
        $('ca-detail-content').innerHTML = html;
        $('ca-layer-detail').scrollTop = 0;
    },

    caRefreshStateIfVisible: function(roleId) {
        if (this.caCurrentDetailType !== 'state') return;
        if (String(this.caCurrentRoleId) !== String(roleId)) return;
        var detailLayer = $('ca-layer-detail');
        if (!detailLayer || detailLayer.style.display === 'none') return;
        this.caOpenDetail('state', '当前状态');
    },

    // 手动新增/编辑/删除「角色记忆」；用户编辑过的条目自动保护。
    _caMemoryList: function(c) {
        return (Array.isArray(c.longTermMemory) ? c.longTermMemory : []).filter(function(m) {
            return m && Array.isArray(m.categories) && String(m.content || '').trim();
        });
    },
    _caExperienceList: function(c) { return this._caMemoryList(c); },
    _caMemoryGroup: function(memory) {
        var cat = memory && memory.categories && memory.categories[0];
        if (cat === 'promise' || cat === 'goal_event') return 'promise';
        if (cat === 'preference' || cat === 'user_related_fact') return 'about';
        return 'shared';
    },
    _caMemoryCategoryLabel: function(memory) {
        var cat = memory && memory.categories && memory.categories[0];
        return ({ character_experience:'经历', important_event:'重要节点', relationship_event:'关系变化', promise:'约定', goal_event:'目标', preference:'喜好', user_related_fact:'用户事实' })[cat] || '经历';
    },
    _caMemoryDate: function(memory) {
        var raw = memory && (memory.time || memory.createdAt);
        if (!raw) return 'NOW';
        var d = new Date(raw);
        if (isNaN(d.getTime())) return String(raw);
        return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
    },

    caOpenExperienceEditor: function(index) {
        var self = this;
        var roleId = this.caCurrentRoleId;
        var c = this._ceGetCharacter(roleId);
        if (!c) return;
        var memories = this._caMemoryList(c);
        var isNew = (index === null || index === undefined);
        var target = isNew ? null : memories[index];
        var oldText = target ? (target.reviewStatus === 'pending_update' ? (target.pendingContent || target.content || '') : (target.content || '')) : '';
        var oldCategory = target ? (target.reviewStatus === 'pending_update' ? (target.pendingCategory || target.categories[0]) : target.categories[0]) : 'character_experience';
        var ph = '一条只写一件事，只写确定的事实、经历、约定或喜好。';
        var cats = [
            ['character_experience','共同经历 · 经历'], ['important_event','共同经历 · 重要节点'], ['relationship_event','共同经历 · 关系变化'],
            ['promise','约定与目标 · 约定'], ['goal_event','约定与目标 · 目标'],
            ['preference','关于你 · 喜好'], ['user_related_fact','关于你 · 用户事实']
        ];
        var options = cats.map(function(pair) { return '<option value="' + pair[0] + '" ' + (oldCategory === pair[0] ? 'selected' : '') + '>' + pair[1] + '</option>'; }).join('');
        var html = '<select id="ca-memory-category" style="width:100%;margin-bottom:10px;padding:11px 12px;border-radius:12px;border:1px solid var(--border-light);background:var(--bg-input);color:var(--text-main);font-size:14px;">' + options + '</select>' +
            '<textarea id="ca-exp-input" placeholder="' + esc(ph) + '" style="width:100%;height:180px;box-sizing:border-box;padding:12px;background:var(--bg-card);border:1px solid var(--border-light);border-radius:12px;color:var(--text-main);font-size:14px;line-height:1.7;resize:none;white-space:pre-wrap;">' + esc(oldText) + '</textarea>';
        var mask = document.getElementById('p-modal-mask');
        document.getElementById('p-modal-title').innerText = isNew ? '新增记忆' : '编辑记忆';
        document.getElementById('p-modal-body').innerHTML = html;
        document.getElementById('p-modal-body').style.whiteSpace = 'normal';
        document.getElementById('p-btn-cancel').style.display = 'block';
        var btn = document.getElementById('p-btn-confirm');
        btn.innerText = '保存'; btn.style.display = 'block';
        btn.onclick = function() {
            var text = (document.getElementById('ca-exp-input').value || '').trim();
            var category = document.getElementById('ca-memory-category').value;
            if (!text) { app.showModal('提示', '内容不能为空', '知道啦'); return; }
            self._ceWriteCharacter(roleId, function(ch) {
                if (!Array.isArray(ch.longTermMemory)) ch.longTermMemory = [];
                var now = Date.now();
                if (isNew) {
                    ch.longTermMemory.push({ id: 'ce_mem_' + now + '_' + Math.random().toString(36).substr(2, 6), content: text, categories: [category], tags: [], keywords: [], time: null, importance: 80, importanceLevel: 3, relevance: [category], source: 'manual', protected: true, createdAt: now, updatedAt: now });
                } else {
                    var cur = self._caMemoryList(ch)[index];
                    if (!cur) return;
                    cur.content = text; cur.categories = [category]; cur.updatedAt = now;
                    cur.protected = true; cur.editedByUser = true; cur.source = cur.source || 'manual';
                    if (cur.reviewStatus !== 'pending_add') delete cur.reviewStatus;
                    delete cur.pendingContent; delete cur.pendingCategory; delete cur.pendingKeywords; delete cur.pendingImportanceLevel; delete cur.pendingDelete;
                }
            });
            app.closeModal(mask);
            self.caOpenDetail('history', '角色记忆');
        };
        app.openModal(mask);
        setTimeout(function() { var ta = document.getElementById('ca-exp-input'); if (ta) ta.focus(); }, 50);
    },

    caDeleteExperience: function(index) {
        var self = this;
        var roleId = this.caCurrentRoleId;
        var c = this._ceGetCharacter(roleId);
        if (!c) return;
        var target = this._caMemoryList(c)[index];
        if (!target) return;
        this.showModal('确认删除', '删除这条记忆后，它不会再进入角色的记忆上下文。', '确定删除', function() {
            self._ceWriteCharacter(roleId, function(ch) {
                var pos = (Array.isArray(ch.longTermMemory) ? ch.longTermMemory : []).indexOf(target);
                if (pos !== -1) ch.longTermMemory.splice(pos, 1);
            });
            self.caOpenDetail('history', '角色记忆');
        });
    },

    caRelationEditIndex: null,

    caOpenRelationEditor: function(editIndex) {
        this.caRelationEditIndex = (editIndex === undefined || editIndex === null) ? null : editIndex;
        var c = this._ceGetCharacter(this.caCurrentRoleId);
        if (!c) return;
        var rels = Array.isArray(c.relationships) ? c.relationships : [];
        var select = $('ca-relation-target');
        if (!select) return;
        var allChars = (app.characterEngine && app.characterEngine.characters) ? app.characterEngine.characters : (app.roles || []).map(function(r) { return { id: r.id, profile: { name: r.name }, isSystem: r.isSystem }; });
        var options = '<option value="">请选择角色</option>';
        var self = this;
        allChars.forEach(function(ch) {
            if (!ch || !ch.profile) return;
            if (ch.isSystem === true) return;
            if (ch.profile.name === '手机小助手') return;
            if (String(ch.id) === String(self.caCurrentRoleId)) return;
            options += '<option value="' + ch.id + '">' + self._momentEscape(ch.profile.name || '未命名') + '</option>';
        });
        options += '<option value="__custom__">手动输入其他角色...</option>';
        select.innerHTML = options;
        // 回显
        if (this.caRelationEditIndex !== null && rels[this.caRelationEditIndex]) {
            var r = rels[this.caRelationEditIndex];
            $('ca-relation-title').innerText = '编辑关系';
            if (r.targetCharacterId) {
                select.value = r.targetCharacterId;
                $('ca-relation-custom-field').style.display = 'none';
            } else {
                select.value = '__custom__';
                $('ca-relation-custom-field').style.display = 'block';
                $('ca-relation-custom-name').value = r.targetName || '';
            }
            $('ca-relation-text').value = r.relationText || r.relation || '';
            $('ca-relation-note').value = r.note || '';
            $('ca-relation-delete-btn').style.display = 'block';
        } else {
            $('ca-relation-title').innerText = '新增关系';
            select.value = '';
            $('ca-relation-custom-field').style.display = 'none';
            $('ca-relation-custom-name').value = '';
            $('ca-relation-text').value = '';
            $('ca-relation-note').value = '';
            $('ca-relation-delete-btn').style.display = 'none';
        }
        $('ca-relation-overlay').classList.add('show');
    },

    caOnTargetChange: function() {
        var val = $('ca-relation-target').value;
        var isCustom = val === '__custom__';
        $('ca-relation-custom-field').style.display = isCustom ? 'block' : 'none';
    },

    caCloseRelationEditor: function() {
        $('ca-relation-overlay').classList.remove('show');
        this.caRelationEditIndex = null;
    },

    caSaveRelation: function() {
        var targetVal = $('ca-relation-target').value;
        var relText = $('ca-relation-text').value.trim();
        var note = $('ca-relation-note').value.trim();
        var isCustom = targetVal === '__custom__';
        var bidir = !isCustom;
        var customName = $('ca-relation-custom-name').value.trim();
        if (!targetVal) { app.showModal('提示', '请选择对方角色', '确定'); return; }
        if (isCustom && !customName) { app.showModal('提示', '请输入角色名字', '确定'); return; }
        if (!relText) { app.showModal('提示', '请填写关系描述', '确定'); return; }
        if (!isCustom && String(targetVal) === String(this.caCurrentRoleId)) { app.showModal('提示', '不能选择自己作为关系对象', '确定'); return; }
        var self = this;
        var roleId = this.caCurrentRoleId;
        var targetId = isCustom ? null : targetVal;
        var targetName = isCustom ? customName : null;
        var linkGroupIdToCreate = null;
        // 先写入当前角色
        this._ceWriteCharacter(roleId, function(ch) {
            if (!Array.isArray(ch.relationships)) ch.relationships = [];
            if (self.caRelationEditIndex !== null && ch.relationships[self.caRelationEditIndex]) {
                var existing = ch.relationships[self.caRelationEditIndex];
                // 如果之前是双向，现在改了目标或取消双向，先解绑旧的
                if (existing.linkGroupId && existing.targetCharacterId && (existing.bidirectionalLinked && (!bidir || String(existing.targetCharacterId) !== String(targetId)))) {
                    self._caUnbindReverse(existing.targetCharacterId, existing.linkGroupId);
                    existing.linkGroupId = null;
                }
                existing.targetCharacterId = targetId;
                existing.targetName = targetName;
                existing.relationText = relText;
                existing.note = note;
                existing.bidirectionalLinked = bidir && !isCustom;
                if (existing.bidirectionalLinked && !existing.linkGroupId) {
                    var gid = 'rel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
                    existing.linkGroupId = gid;
                    linkGroupIdToCreate = gid;
                }
            } else {
                var newRel = {
                    targetCharacterId: targetId,
                    targetName: targetName,
                    relationText: relText,
                    note: note,
                    bidirectionalLinked: bidir && !isCustom,
                    linkGroupId: null
                };
                if (newRel.bidirectionalLinked) {
                    var gid2 = 'rel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
                    newRel.linkGroupId = gid2;
                    linkGroupIdToCreate = gid2;
                }
                ch.relationships.push(newRel);
            }
        });
        // 在_ceWriteCharacter之外处理反向关系，避免嵌套
        if (linkGroupIdToCreate && targetId) {
            this._caCreateReverse(targetId, roleId, linkGroupIdToCreate);
        }
        this.caCloseRelationEditor();
        this.caOpenDetail('relations', '关系档案');
    },

    _caCreateReverse: function(targetRoleId, fromRoleId, linkGroupId) {
        this._ceWriteCharacter(targetRoleId, function(ch) {
            if (!Array.isArray(ch.relationships)) ch.relationships = [];
            var exists = ch.relationships.some(function(r) { return r.linkGroupId === linkGroupId; });
            if (exists) return;
            ch.relationships.push({
                targetCharacterId: fromRoleId,
                targetName: null,
                relationText: '',
                note: '（系统自动生成反向关系，请补充关系描述）',
                bidirectionalLinked: true,
                linkGroupId: linkGroupId
            });
        });
    },

    _caUnbindReverse: function(targetRoleId, linkGroupId) {
        this._ceWriteCharacter(targetRoleId, function(ch) {
            if (!Array.isArray(ch.relationships)) return;
            ch.relationships.forEach(function(r) {
                if (r.linkGroupId === linkGroupId) {
                    r.bidirectionalLinked = false;
                    r.linkGroupId = null;
                }
            });
        });
    },

    caEditRelation: function(index) {
        this.caOpenRelationEditor(index);
    },

    caToggleFriend: function() {
        var roleId = this.caCurrentRoleId;
        if (!roleId) return;
        var isFriend = this._ceIsTalkyFriend(roleId);
        if (isFriend) {
            // 移出Talky
            this._ceSetTalkyEnabled(roleId, false);
            this.caUpdateFriendBtn();
            app.showModal('已移除', '该角色已移除好友，聊天列表不再显示', '确定');
        } else {
            // 加入好友前，先弹窗问备注
            var c = app._ceGetCharacter(roleId);
            var realName = (c && c.profile && c.profile.realName) || (c && c.profile && c.profile.name) || '角色';
            app.quickEditTarget = 'caFriendRemark';
            app.quickEditCaRoleId = roleId;
            $('quick-edit-title').innerText = '给「' + realName + '」备注';
            $('quick-edit-input').value = realName;
            $('pop-quick-edit').style.display = 'flex';
            var detectBtn = document.querySelector('#pop-quick-edit .quick-detect-btn');
            if (detectBtn) detectBtn.style.display = 'none';
        }
    },

    caUpdateFriendBtn: function() {
        var btn = $('ca-friend-status');
        if (!btn) return;
        var isFriend = this._ceIsTalkyFriend(this.caCurrentRoleId);
        btn.innerText = isFriend ? '移除好友' : '加入好友';
    },

    caDeleteRelation: function(index) {
        var self = this;
        var roleId = this.caCurrentRoleId;
        app.showModal('确认删除', '确定删除这条关系吗？', '删除', function() {
            var r = null;
            // 先读取要删除的关系信息
            var c = self._ceGetCharacter(roleId);
            if (c && Array.isArray(c.relationships) && c.relationships[index]) {
                r = c.relationships[index];
            }
            // 删除当前角色的关系
            self._ceWriteCharacter(roleId, function(ch) {
                if (!Array.isArray(ch.relationships)) return;
                ch.relationships.splice(index, 1);
            });
            // 解绑对方
            if (r && r.bidirectionalLinked && r.linkGroupId && r.targetCharacterId) {
                self._caUnbindReverse(r.targetCharacterId, r.linkGroupId);
            }
            self.caOpenDetail('relations', '关系档案');
        });
    },

    caDeleteRelationFromEditor: function() {
        var index = this.caRelationEditIndex;
        if (index === null || index === undefined) return;
        this.caCloseRelationEditor();
        this.caDeleteRelation(index);
    },


    // 将 API 错误信息翻译成普通人能看懂的话
    translateAPIError(msg) {
        if (!msg) return '未知错误，请检查网络连接';
        var m = msg.toLowerCase();
        if (m.indexOf('authentication') !== -1 || m.indexOf('invalid') !== -1 || m.indexOf('api key') !== -1 || m.indexOf('unauthorized') !== -1 || m.indexOf('401') !== -1 || m.indexOf('403') !== -1) {
            return 'API Key 不正确或已失效，请检查设置中的密钥是否填写正确';
        }
        if (m.indexOf('timeout') !== -1 || m.indexOf('timed out') !== -1 || m.indexOf('econnrefused') !== -1 || m.indexOf('enotfound') !== -1 || m.indexOf('network') !== -1 || m.indexOf('fetch') !== -1 || m.indexOf('failed to fetch') !== -1) {
            return '网络连接失败，请检查网络或代理地址是否正确';
        }
        if (m.indexOf('rate') !== -1 || m.indexOf('limit') !== -1 || m.indexOf('429') !== -1 || m.indexOf('too many') !== -1) {
            return '请求太频繁了，请稍后再试';
        }
        if (m.indexOf('quota') !== -1 || m.indexOf('insufficient') !== -1 || m.indexOf('balance') !== -1 || m.indexOf('402') !== -1) {
            return '账户余额不足，请充值后重试';
        }
        if (m.indexOf('model') !== -1 || m.indexOf('not found') !== -1 || m.indexOf('404') !== -1) {
            return '模型名称不正确，请检查设置中选中的模型';
        }
        if (m.indexOf('context') !== -1 || m.indexOf('length') !== -1 || m.indexOf('token') !== -1) {
            return '内容过长，请缩短输入后重试';
        }
        if (m.indexOf('server') !== -1 || m.indexOf('500') !== -1 || m.indexOf('502') !== -1 || m.indexOf('503') !== -1) {
            return '服务端暂时不可用，请稍后重试';
        }
        // 截取前 80 个字符作为兜底
        return msg.length > 80 ? msg.substring(0, 80) + '...' : msg;
    },

    // 通用本地下载：Blob 分块接收数据，避免把大型备份再拼成一整根字符串。
    _backupDownloadParts: function(parts, filename) {
        var blob = new Blob(parts, { type: 'text/plain' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        // iPhone 读取大型 Blob 较慢，过早销毁链接会导致下载失败或页面重载。
        setTimeout(function() { URL.revokeObjectURL(url); }, 60000);
        return blob.size;
    },
    _backupDownloadJson: function(data, filename) {
        return app._backupDownloadParts([JSON.stringify(data)], filename);
    },
    _backupBlobToDataUrl: function(blob) {
        return new Promise(function(resolve) {
            if (!blob) { resolve(''); return; }
            if (typeof blob === 'string') { resolve(blob.indexOf('data:') === 0 ? blob : ''); return; }
            if (typeof Blob === 'undefined' || !(blob instanceof Blob) || typeof FileReader === 'undefined') { resolve(''); return; }
            var reader = new FileReader();
            reader.onload = function() { resolve(typeof reader.result === 'string' ? reader.result : ''); };
            reader.onerror = function() { resolve(''); };
            try { reader.readAsDataURL(blob); } catch (e) { resolve(''); }
        });
    },
    _backupDataUrlToBlob: function(data, fallbackType) {
        if (!data || typeof data !== 'string' || data.indexOf('data:') !== 0) return null;
        try {
            var comma = data.indexOf(',');
            if (comma < 0) return null;
            var head = data.slice(5, comma);
            var body = data.slice(comma + 1);
            if (head.indexOf(';base64') === -1) return null;
            var mime = head.split(';')[0] || fallbackType || 'application/octet-stream';
            var binary = atob(body), bytes = new Uint8Array(binary.length);
            for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            return new Blob([bytes], { type: mime });
        } catch (e) { return null; }
    },
    // 音乐原始记录含 File/Blob，逐首编码，避免多首歌曲同时放大内存。
    _backupSerializeMusicSong: function(s) {
        if (!s || !s.id) return Promise.resolve(null);
        var item = {
            id: String(s.id), title: String(s.title || ''), artist: String(s.artist || ''),
            duration: Number(s.duration) || 0, lrc: String(s.lrc || ''), addedAt: Number(s.addedAt) || 0,
            audio: '', audioType: (s.blob && s.blob.type) || '', audioName: (s.blob && s.blob.name) || '',
            cover: '', coverType: (s.cover && s.cover.type) || ''
        };
        return app._backupBlobToDataUrl(s.blob).then(function(audio) {
            item.audio = audio;
            return app._backupBlobToDataUrl(s.cover);
        }).then(function(cover) {
            item.cover = cover;
            return item;
        }).catch(function() { return item; });
    },
    _backupRestoreMusic: function(s) {
        if (!s || !s.id) return null;
        var audioData = typeof s.audio === 'string' ? s.audio : (typeof s.blob === 'string' ? s.blob : '');
        var blob = audioData ? app._backupDataUrlToBlob(audioData, s.audioType || 'audio/mpeg') : (typeof Blob !== 'undefined' && s.blob instanceof Blob ? s.blob : null);
        if (!blob) return null; // 旧备份中的 blob:{} 已无音频字节，不能制造可播放的幽灵歌曲
        var coverData = typeof s.cover === 'string' ? s.cover : '';
        var cover = coverData ? app._backupDataUrlToBlob(coverData, s.coverType || 'image/jpeg') : (typeof Blob !== 'undefined' && s.cover instanceof Blob ? s.cover : null);
        return {
            id: String(s.id), title: String(s.title || ''), artist: String(s.artist || ''),
            duration: Number(s.duration) || 0, blob: blob, cover: cover,
            lrc: String(s.lrc || ''), addedAt: Number(s.addedAt) || Date.now()
        };
    },
    // 费用体检：白名单导出，不带角色名、摘要、人设、聊天正文、附件或任何密钥。
    exportUsageAudit: function() {
        var logs = app.characterEngine && Array.isArray(app.characterEngine.requestLogs) ? app.characterEngine.requestLogs.slice() : [];
        if (!logs.length) { app.showModal('还没有费用日志', '先正常聊几条或完成一次记忆压缩，再来导出。', '知道啦'); return; }
        function numbersOnly(obj, depth) {
            var out = {};
            if (!obj || typeof obj !== 'object' || depth > 3) return out;
            Object.keys(obj).forEach(function(k) {
                var v = obj[k];
                if (typeof v === 'number' && isFinite(v)) out[k] = v;
                else if (v && typeof v === 'object' && !Array.isArray(v)) {
                    var nested = numbersOnly(v, depth + 1);
                    if (Object.keys(nested).length) out[k] = nested;
                }
            });
            return out;
        }
        var cleanLogs = logs.map(function(e) {
            var refs = Array.isArray(e.refItems) ? e.refItems.map(function(r) {
                return { type: String((r && r.type) || '').slice(0, 40), chars: Number(r && r.chars) || 0 };
            }) : [];
            return {
                ts: Number(e.ts) || 0, roleId: e.roleId, scene: String(e.scene || '').slice(0, 40),
                callType: String(e.callType || '').slice(0, 40), segmentChars: numbersOnly(e.segmentChars, 0),
                refItems: refs, boundaryTs: Number(e.boundaryTs) || 0, cache: !!e.cache,
                usage: numbersOnly(e.usage, 0)
            };
        });
        var now = new Date();
        app._backupDownloadJson({ format: 'isle_ink_usage_audit_v1', exportedAt: Date.now(), logCount: cleanLogs.length, logs: cleanLogs },
            '屿野来信_费用体检_' + now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日.txt');
        app.showModal('费用体检已导出', '共导出 ' + cleanLogs.length + ' 条调用记录。', '确定');
    },

    exportData() {
        app.showModal('正在备份', '正在打包头像、聊天图片、语音和歌曲，请稍候…', '知道啦');
        Promise.all([
            app.imageDB.getAll().catch(function() { return []; }),
            app.audioDB.getAll().catch(function() { return []; }),
            new Promise(function(resolve) {
                try {
                    var r = indexedDB.open('yy_music', 1);
                    r.onupgradeneeded = function() {
                        if (!r.result.objectStoreNames.contains('songs')) r.result.createObjectStore('songs', { keyPath: 'id' });
                    };
                    r.onsuccess = function() {
                        try {
                            var tx = r.result.transaction(['songs'], 'readonly');
                            var req = tx.objectStore('songs').getAll();
                            req.onsuccess = function() { resolve(req.result || []); };
                            req.onerror = function() { resolve([]); };
                        } catch (e) { resolve([]); }
                    };
                    r.onerror = function() { resolve([]); };
                } catch (e) { resolve([]); }
            })
        ]).then(function(results) {
            var rawMusic = results[2] || [];
            var data = {
                user: app.user, roles: app.roles, chats: app.chats,
                config: stripSecretsFromConfig(app.config),
                tracesData: app.tracesData, moments: app.moments,
                momentNotifications: app.momentNotifications,
                characterEngine: app.characterEngine,
                callRecords: app.callRecords || [],
                attachments: { images: results[0], audios: results[1] }
            };
            // attachments 是根对象最后一项；先写入其它数据，再逐首追加音乐，避免整库 JSON.stringify。
            var baseJson = JSON.stringify(data);
            var parts = [baseJson.slice(0, -2), ',"music":['];
            baseJson = null;
            data = null;
            var firstSong = true;
            return rawMusic.reduce(function(chain, song) {
                return chain.then(function() {
                    return app._backupSerializeMusicSong(song).then(function(item) {
                        if (!item) return;
                        if (!firstSong) parts.push(',');
                        parts.push(JSON.stringify(item));
                        firstSong = false;
                    });
                });
            }, Promise.resolve()).then(function() {
                parts.push(']}}');
                var now = new Date();
                app._backupDownloadParts(parts, '屿野来信_完整备份_' + now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日.txt');
                var musicReady = 0;
                for (var i = 1; i < parts.length - 1; i++) {
                    if (parts[i] !== ',' && parts[i].indexOf('"audio":"data:') !== -1) musicReady++;
                }
                var musicFailed = rawMusic.length - musicReady;
                app.showModal(musicFailed > 0 ? '备份完成（音乐需检查）' : '备份完成',
                    '完整备份已导出。\n音乐：' + musicReady + '/' + rawMusic.length + ' 首。', '确定');
            });
        }).catch(function() {
            app.showModal('备份失败', '打包附件时出错，请重试', '知道啦');
        });
    },
    importData() {
        var fi = $('import-file-input');
        fi.onchange = function(e) {
            var file = e.target.files[0]; if (!file) return;
            var reader = new FileReader();
            reader.onload = function(ev) {
                try {
                    var data = JSON.parse(ev.target.result);
                    if (data.user) app.user = data.user;
                    if (data.roles) app.roles = data.roles;
                    if (data.chats) app.chats = data.chats;
                    if (data.callRecords) app.callRecords = data.callRecords;
                    if (data.config && typeof data.config === 'object') {
                        var _keepKey = app.config && app.config.key;
                        app.config = data.config;
                        if (!app.config.key && _keepKey) app.config.key = _keepKey;
                    }
                    if (data.tracesData) app.tracesData = data.tracesData;
                    if (data.moments) app.moments = data.moments;
                    if (data.momentNotifications) app.momentNotifications = data.momentNotifications;
                    var ceRestoreWarning = '';
                    if (Object.prototype.hasOwnProperty.call(data, 'characterEngine')) {
                        var ce = data.characterEngine;
                        var ceValid = ce && typeof ce === 'object' && ce.schemaVersion === 1 && ce.migrationVersion === 1 && Array.isArray(ce.characters);
                        if (ceValid) {
                            app.characterEngine = ce;
                            localStorage.setItem('pk_characterEngine', JSON.stringify(app.characterEngine));
                        } else {
                            ceRestoreWarning = 'Character Engine 数据无效，已保留当前角色核心数据。';
                        }
                    }
                    app.saveAll(); app._saveFlush();
                    var att = data.attachments || {};
                    var musicRestoreExpected = (att.music || []).length, musicRestoreDone = 0;
                    app.showModal('正在恢复', '正在还原头像、聊天图片、语音和歌曲，请稍候…', '知道啦');
                    Promise.all([
                        app.imageDB.init().then(function() {
                            var tx = app.imageDB.db.transaction(['images'], 'readwrite');
                            var store = tx.objectStore('images');
                            (att.images || []).forEach(function(img) { if (img && img.id) store.put(img); });
                            return new Promise(function(resolve, reject) { tx.oncomplete = resolve; tx.onerror = reject; });
                        }).catch(function() {}),
                        app.audioDB.init().then(function() {
                            var tx = app.audioDB.db.transaction(['audios'], 'readwrite');
                            var store = tx.objectStore('audios');
                            (att.audios || []).forEach(function(au) { if (au && au.id) store.put(au); });
                            return new Promise(function(resolve, reject) { tx.oncomplete = resolve; tx.onerror = reject; });
                        }).catch(function() {}),
                        new Promise(function(resolve) {
                            try {
                                var r = indexedDB.open('yy_music', 1);
                                r.onupgradeneeded = function() {
                                    if (!r.result.objectStoreNames.contains('songs')) r.result.createObjectStore('songs', { keyPath: 'id' });
                                };
                                r.onsuccess = function() {
                                    try {
                                        var tx = r.result.transaction(['songs'], 'readwrite');
                                        var store = tx.objectStore('songs');
                                        (att.music || []).forEach(function(s) {
                                            var restoredSong = app._backupRestoreMusic(s);
                                            if (restoredSong) {
                                                var putSong = store.put(restoredSong);
                                                putSong.onsuccess = function() { musicRestoreDone++; };
                                            }
                                        });
                                        tx.oncomplete = resolve; tx.onerror = resolve;
                                    } catch (e) { resolve(); }
                                };
                                r.onerror = function() { resolve(); };
                            } catch (e) { resolve(); }
                        })
                    ]).then(function() {
                        var musicRestoreFailed = Math.max(0, musicRestoreExpected - musicRestoreDone);
                        var musicRestoreText = musicRestoreExpected ? '\n音乐：' + musicRestoreDone + '/' + musicRestoreExpected + ' 首已恢复。' : '';
                        if (musicRestoreFailed) musicRestoreText += '\n未恢复的旧备份歌曲可能只保存了空对象，需要从原音乐库重新备份。';
                        if (ceRestoreWarning || musicRestoreFailed) {
                            app.showModal('恢复完成（请检查）', (ceRestoreWarning || '其他数据已恢复。') + musicRestoreText, '刷新', function() { location.reload(); });
                        } else {
                            app.showModal('恢复完成', '恢复完成！刷新页面后生效 ✨' + musicRestoreText, '刷新', function() { location.reload(); });
                        }
                    });
                } catch (err) {
                    app.showModal('导入失败', '文件格式不对哦，换一个试试～', '知道啦');
                }
                fi.value = '';
            };
            reader.readAsText(file);
        };
        fi.click();
    },

    getLetters(roleId) { var role = app.roles.find(function(r) { return r.id === roleId; }); return role ? (role.letters || []) : []; },
    saveLetters(roleId, letters) { var role = app.roles.find(function(r) { return r.id === roleId; }); if (role) { role.letters = letters; app.saveAll(); } },
    updateMailboxBadge() { var badge = $('mailbox-badge'); if (!badge) return; var unread = 0; app.roles.forEach(function(r) { if (r.id === 1) return; (r.letters || []).forEach(function(l) { if (!l.read) unread++; }); }); if (unread > 0) badge.classList.add('show'); else badge.classList.remove('show'); },
    showLetterToast(title, time) { var existing = document.getElementById('letter-toast'); if (existing) existing.remove(); var toast = document.createElement('div'); toast.id = 'letter-toast'; toast.className = 'toast-letter'; toast.innerHTML = '<div class="toast-icon"><svg class="ui-icon" aria-hidden="true"><use href="#ui-mail"></use></svg></div><div class="toast-body"><div class="toast-title">' + esc(title) + '</div></div><div class="toast-time">' + esc(time) + '</div>'; toast.onclick = function() { app.navigateTo('mailbox'); toast.remove(); }; document.body.appendChild(toast); setTimeout(function() { toast.classList.add('hide'); setTimeout(function() { toast.remove(); }, 400); }, 4000); },
    // 计算某角色当前计入"写信门槛"的消息数：从上次收信次日 00:00 起数，系统消息除外，其余所有类型都算
    countLetterEligibleMessages(roleId) {
        var msgs = app.chats[roleId] || [];
        var role = app.roles.find(function(r) { return r.id === roleId; });
        var startTs = 0;
        if (role && role.lastLetterDate) {
            var d = new Date(role.lastLetterDate);
            d.setDate(d.getDate() + 1);
            d.setHours(0, 0, 0, 0);
            startTs = d.getTime();
        }
        var count = 0;
        for (var i = 0; i < msgs.length; i++) {
            var m = msgs[i];
            if (m.ts < startTs) continue;
            if (m.msgType === 'system_event') continue;
            if (app._isHistDebugBubble(m)) continue;
            count++;
        }
        return count;
    },
    checkPendingLetter() { app.roles.forEach(function(role) { if (role.pendingLetterDate) { var today = app._ceLocalDayKey(); if (role.pendingLetterDate !== today) { role.pendingLetterDate = null; } } }); app.saveAll(); },
    setPendingLetter(roleId) { var role = app.roles.find(function(r) { return r.id === roleId; }); if (!role) return; var today = app._ceLocalDayKey(); role.pendingLetterDate = today; app.saveAll(); },
    deliverPendingLetter: async function() {
        var roleId = app.activeRoleId;
        if (!roleId) return;
        var role = app.roles.find(function(r) { return String(r.id) === String(roleId); });
        if (!role || role.id === 1) return;
        if (!app._ceGetBehaviorValue(role, 'proactiveLetters') || !role.pendingLetterDate) return;
        app._letterDeliveryLocks = app._letterDeliveryLocks || {};
        var lockKey = String(role.id);
        if (app._letterDeliveryLocks[lockKey]) return;
        var letters = Array.isArray(role.letters) ? role.letters : [];
        var minimumDays = app._ceGetBehaviorFrequency(role, 'proactiveLettersMinDays');
        var lastLetter = role.lastLetterAt || role.lastLetterDate || (letters.length ? letters[letters.length - 1].date : null);
        var daysSinceLetter = app._ceDaysSinceDate(lastLetter);
        if (daysSinceLetter !== null && daysSinceLetter < minimumDays) return;
        // 兼容旧记录：如果最近一次来信日期在最低间隔内，也不发送。
        var now = Date.now();
        var recentlySent = letters.some(function(letter) {
            var time = letter && letter.date ? new Date(letter.date).getTime() : NaN;
            return isFinite(time) && now - time >= 0 && now - time < minimumDays * 86400000;
        });
        if (recentlySent) return;
        app._letterDeliveryLocks[lockKey] = true;
        try {
            var today = app._ceLocalDayKey();
            var letterContent = await app.generateLetter(role, 'emotion');
            if (!letterContent) return;
            // 生成过程中若用户关闭主动来信，则不落库。
            if (!app._ceGetBehaviorValue(role, 'proactiveLetters')) return;
            letters.push({ id: Date.now().toString(), content: letterContent, date: today, read: false });
            role.letters = letters;
            role.lastLetterDate = today;
            role.lastLetterAt = app._ceNow();
            role.pendingLetterDate = null;
            app.saveAll();
            app.showLetterToast(app._ceName(role) + '来信', new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }));
            app.updateMailboxBadge();
        } catch (e) {
            console.warn('主动来信发送失败', e);
        } finally {
            delete app._letterDeliveryLocks[lockKey];
        }
    },
async generateLetter(role, triggerType) {
    var cfg = app.config;
    if (!cfg.key) return null;
    // 名字优先级：优先用该角色绑定的用户人设名称（非默认人设），否则用"我"的名字
    var userName = app.user.homeName || '用户';
    var personaBinding = app._ceUserPersona(role); var personaId = (personaBinding && personaBinding.personaId) || app.activePersonaId || 'preset_default_persona';
    var activePersona = app.personas.find(function(p) { return p.id === personaId; });
    if (activePersona && !activePersona.isPreset && activePersona.name && activePersona.name.trim() && activePersona.name !== '默认') {
        userName = activePersona.name.trim();
    }
    // 取触发信件时最近25句对话作为背景（跳过系统消息）
    var recentMsgs = (app.chats[role.id] || []).filter(function(m) { return m.msgType !== 'system_event' && !app._isHistDebugBubble(m); }).slice(-25);
    var dialogueSummary = '';
    for (var di = 0; di < recentMsgs.length; di++) {
        var dm = recentMsgs[di];
        var dSpeaker = (dm.sender === 'user') ? userName : app._ceName(role);
        var dContent = dm.content ? (dm.content.text || '') : '';
        if (dContent) dialogueSummary += dSpeaker + '：' + dContent + '\n';
    }
    var memoryContext = app.getMemoryContext('letter', role, { contextSummary: dialogueSummary });
    // 字数随机 200~450
    var wordCount = Math.floor(Math.random() * 251) + 200;
    var letterPrompt = '';
    if (triggerType === 'emotion') letterPrompt = '昨晚跟' + userName + '聊天时有些话没说完，写了一封信。' + wordCount + '字以内。开头"' + userName + '："，结尾"—— ' + app._ceName(role) + '"';
    else if (triggerType === 'manual') letterPrompt = userName + '让你写封信。' + wordCount + '字以内。开头"' + userName + '："，结尾"—— ' + app._ceName(role) + '"';
    try {
        var msgs = [{ role: 'system', content: memoryContext + '\n\n' + letterPrompt }, { role: 'user', content: '请写信。' }];
        // 统一使用 OpenAI 兼容格式
        var resp = await app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: msgs })
        });
        var d = await resp.json();
        return d.choices?.[0]?.message?.content || '';
    } catch(e) {
        return null;
    }
},
    async requestRoleLetter() { var roleId = app.activeRoleId; if (!roleId) return; var role = app.roles.find(function(r) { return r.id === roleId; }); if (!role || role.id === 1) return; app.showModal('写信中', app._ceName(role) + '正在给你写信...', '后台写信', function() { app.backgroundWriteLetter(role); }); },
    async backgroundWriteLetter(role) { var letterContent = await app.generateLetter(role, 'manual'); if (letterContent) { var today = new Date().toDateString(); var letters = app.getLetters(role.id); letters.push({ id: Date.now().toString(), content: letterContent, date: today, read: false }); app.saveLetters(role.id, letters); app.updateMailboxBadge(); app.showLetterToast(app._ceName(role) + '来信', new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })); } },
    renderMailbox() { var content = $('mailbox-content'); if (!content) return; var allLetters = []; app.roles.forEach(function(r) { if (r.id === 1) return; (r.letters || []).forEach(function(l) { allLetters.push({ roleName: app._ceName(r), roleId: r.id, id: l.id, content: l.content, date: l.date, read: l.read }); }); }); allLetters.sort(function(a, b) { return b.date.localeCompare(a.date); }); if (allLetters.length === 0) { content.innerHTML = '<div style="text-align:center;color:var(--text-sub);padding:60px;">还没有信哦 ♡<br>在 Pocket Chat 里跟角色聊到情绪深处，<br>他们会给你写信的</div>'; return; } content.innerHTML = allLetters.map(function(l) { var preview = l.content.replace(/\n/g, ' ').substring(0, 40); return '<div class="letter-list-item' + (l.read ? ' read' : '') + '" onclick="app.openMailboxLetter(' + l.roleId + ',\'' + escJs(l.id) + '\')"><div class="unread-dot"></div><div style="flex:1;min-width:0;"><div class="letter-date">' + esc(l.roleName) + ' · ' + esc(l.date) + '</div><div class="letter-preview">' + esc(preview) + '...</div></div><div class="letter-delete-btn" onclick="event.stopPropagation();app.deleteMailboxLetter(' + l.roleId + ',\'' + escJs(l.id) + '\')">删除</div></div>'; }).join(''); app.bindSwipe(); },
    openMailboxLetter(roleId, id) { var letters = app.getLetters(roleId); var idx = letters.findIndex(function(l) { return l.id === id; }); if (idx === -1) return; letters[idx].read = true; app.saveLetters(roleId, letters); app.renderMailbox(); app.updateMailboxBadge(); app.showEnvelope(letters[idx].content); },
    deleteMailboxLetter(roleId, id) { app.showModal('删除信件', '确定要删除这封信吗？', '确定删除', function() { var letters = app.getLetters(roleId).filter(function(l) { return l.id !== id; }); app.saveLetters(roleId, letters); app.renderMailbox(); app.updateMailboxBadge(); }); },
    bindSwipe() { document.querySelectorAll('.letter-list-item').forEach(function(item) { var startX = 0; item.addEventListener('touchstart', function(e) { startX = e.touches[0].clientX; }); item.addEventListener('touchend', function(e) { var diff = startX - e.changedTouches[0].clientX; if (diff > 50) item.classList.add('swiped'); else if (diff < -30) item.classList.remove('swiped'); }); }); },
    showEnvelope(letterContent) {
        app.envelopeStep = 0; app.envelopeLetterContent = letterContent;
        var wrap = document.getElementById('envelopeWrap');
        wrap.className = 'envelope-wrap';
        document.getElementById('envelopeOverlay').classList.add('show');
        wrap.classList.remove('hidden');
        setTimeout(function() { wrap.classList.add('step-1'); app.envelopeStep = 1; }, 300);
        setTimeout(function() { wrap.classList.add('step-2'); app.envelopeStep = 2; }, 800);
        setTimeout(function() { wrap.classList.add('step-3'); app.envelopeStep = 3; }, 1300);
        setTimeout(function() { wrap.classList.add('step-4'); app.envelopeStep = 4; }, 2000);
    },
    envelopeClick() { if (app.envelopeStep === 4) { app.hideEnvelope(); app.showFullLetter(app.envelopeLetterContent); } },
    hideEnvelope() {
        var wrap = document.getElementById('envelopeWrap');
        wrap.classList.add('hidden'); wrap.className = 'envelope-wrap hidden';
        document.getElementById('envelopeOverlay').classList.remove('show');
        app.envelopeStep = 0;
    },
    showFullLetter(content) { document.getElementById('fullLetterContent').innerText = content; document.getElementById('fullOverlay').classList.add('active'); },

    tracesGetChars() { return app.roles.filter(function(r) { return !r.isSystem && r.id !== 1; }); },
    tracesGetCharData(roleId) {
        var key = 'role_' + roleId;
        if (!app.tracesData[key]) app.tracesData[key] = { cards: [] };
        var data = app.tracesData[key];
        // 清理过期短期卡片（3天）
        if (Array.isArray(data.cards)) {
            var now = Date.now();
            var threeDays = 3 * 86400000;
            data.cards = data.cards.filter(function(c) {
                if (c && c.memoryType === 'short' && c.timestamp && (now - c.timestamp) > threeDays) {
                    return false;
                }
                return true;
            });
        }
        return data;
    },

    tracesRenderCharRow() {
        var chars = app.tracesGetChars();
        var list = $('traces-session-list'); if (!list) return;
        if (chars.length === 0) { list.innerHTML = '<div style="text-align:center;padding:60px 20px;color:var(--text-sub);font-size:14px;">还没有角色，去PocketChat创建吧</div>'; return; }
        var html = '';
        chars.forEach(function(c) {
            var rid = String(c.id);
            var msgs = (app.tracesChats && app.tracesChats[rid]) || [];
            var lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
            // 见面时间显示
            var timeStr = '';
            if (lastMsg && lastMsg.ts) {
                var diff = Date.now() - lastMsg.ts;
                if (diff < 3600000) timeStr = Math.max(1, Math.floor(diff/60000)) + '分钟前';
                else if (diff < 86400000) timeStr = Math.floor(diff/3600000) + '小时前';
                else timeStr = Math.floor(diff/86400000) + '天前';
            }
            // 状态文案：有过消息→上次见面+最后一句；没见过→点这里开始
            var subText;
            if (lastMsg) {
                var loc = (app.tracesMeta && app.tracesMeta[rid] && app.tracesMeta[rid].location) || '';
                subText = (loc ? loc + ' · ' : '') + (lastMsg.sender === 'me' ? '我：' : '') + (lastMsg.text || '').replace(/\n/g,' ').slice(0, 22);
            } else {
                subText = '还没见过面，点这里开始';
            }
            // 头像
            var avatarHtml = '';
            if (c.avatar && c.avatar.indexOf('img_')===0 && app.imageDB) {
                avatarHtml = '<img data-imgid="'+c.avatar+'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" onerror="this.style.display=\'none\'">';
            } else if (c.avatar) {
                avatarHtml = '<img src="'+c.avatar+'" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
            }
            if (!avatarHtml) {
                var nm = (c.name||'?').charAt(0);
                avatarHtml = '<div style="width:100%;height:100%;border-radius:50%;background:linear-gradient(145deg,#c8d6e5,#a8b8cc);display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;font-weight:600;">'+esc(nm)+'</div>';
            }
            html += '<div onclick="app.tracesOpenSession(' + c.id + ')" class="traces-session-item">' +
                '<div class="traces-session-avatar">' + avatarHtml + '</div>' +
                '<div style="flex:1;min-width:0;">' +
                    '<div style="display:flex;justify-content:space-between;align-items:baseline;">' +
                        '<div style="font-size:15px;font-weight:600;color:var(--text-main);">' + esc(c.name) + '</div>' +
                        (timeStr ? '<div style="font-size:11px;color:var(--text-sub);opacity:.7;">'+timeStr+'</div>' : '') +
                    '</div>' +
                    '<div style="font-size:12px;color:var(--text-sub);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(subText) + '</div>' +
                '</div></div>';
        });
        list.innerHTML = html;
        list.querySelectorAll('img[data-imgid]').forEach(function(img) {
            var imgId = img.getAttribute('data-imgid');
            if (imgId && app.imageDB.get) {
                var p = app.imageDB.get(imgId);
                if (p && p.then) p.then(function(data){ if(data) img.src=data; }).catch(function(){});
                else if (p) img.src = p;
            }
        });
    },

    // 打开某个角色的线下会话：有进行中会面就恢复，没有就新建
    tracesOpenSession(roleId) {
        app.tracesActiveCharId = roleId;
        app.editorSource = 'traces';
        app.tracesContextMessages = [];
        app.tracesContextSummary = '';
        app.tracesStartEditor('chat');
    },


    tracesSelectChar(roleId) { app.tracesActiveCharId = roleId; app.tracesRenderCharRow(); },

    scriptGetCharData(roleId) {
        var key = 'role_' + roleId;
        if (!app.scriptData[key]) app.scriptData[key] = { stories: [] };
        if (!Array.isArray(app.scriptData[key].stories)) app.scriptData[key].stories = [];
        return app.scriptData[key];
    },
    pomoActiveCharId: null,
    pomoTab: 'session',
    _pomoTimer: null,

    pomoEnsureData: function() {
        if (!app.pomoData || typeof app.pomoData !== 'object') app.pomoData = {};
        var d = app.pomoData;
        if (!d.settings || typeof d.settings !== 'object') d.settings = { focus: 25, shortBreak: 5, longBreak: 15, longEvery: 4 };
        d.settings.focus = Number(d.settings.focus) || 25;
        d.settings.shortBreak = Number(d.settings.shortBreak) || 5;
        d.settings.longBreak = Number(d.settings.longBreak) || 15;
        d.settings.longEvery = Number(d.settings.longEvery) || 4;
        if (!d.stats || typeof d.stats !== 'object') d.stats = { totalFocusMin: 0, totalPomos: 0, streak: 0, lastDay: null, days: {} };
        if (!d.stats.days) d.stats.days = {};
        if (!Array.isArray(d.history)) d.history = [];
        return d;
    },

    pomoInit: function() {
        app.pomoEnsureData();
        var chars = app.tracesGetChars();
        if (!app.pomoActiveCharId || !chars.find(function(c) { return c.id === app.pomoActiveCharId; })) {
            app.pomoActiveCharId = chars.length ? chars[0].id : null;
        }
        app.pomoRenderCharRow();
        app.pomoRender();
        // 若有进行中的会话，恢复计时（用真实时间戳，切走再回仍准确）
        var cur = app.pomoData.current;
        if (cur && (cur.phase === 'focus' || cur.phase === 'short' || cur.phase === 'long')) {
            app.pomoStartTimer();
        }
    },

    pomoRenderCharRow: function() {
        var chars = app.tracesGetChars();
        var row = $('pm-char-row'); if (!row) return;
        if (!chars.length) { row.innerHTML = '<div class="pm-empty" style="padding:20px;">还没有角色，先去 PocketChat 创建</div>'; return; }
        row.innerHTML = chars.map(function(c) {
            var inner;
            if (c.avatar && c.avatar.startsWith('img_')) {
                inner = '<img src="" data-imgid="' + c.avatar + '" style="display:none;" onerror="this.style.display=\'none\'"><span style="font-size:17px;">' + esc(c.name.charAt(0)) + '</span>';
            } else if (c.avatar) {
                inner = '<img src="' + c.avatar + '">';
            } else {
                inner = esc(c.name.charAt(0));
            }
            return '<div class="pm-char ' + (c.id === app.pomoActiveCharId ? 'on' : '') + '" onclick="app.pomoSelectChar(' + c.id + ')"><div class="av">' + inner + '</div><div class="nm">' + esc(c.name) + '</div></div>';
        }).join('');
        row.querySelectorAll('img[data-imgid]').forEach(function(img) {
            var id = img.getAttribute('data-imgid');
            if (id) app.imageDB.get(id).then(function(data) {
                if (data) { img.src = data; img.style.display = 'block'; var ph = img.parentElement; if (ph && ph.querySelector('span')) ph.querySelector('span').style.display = 'none'; }
            }).catch(function() {});
        });
    },

    pomoSelectChar: function(roleId) {
        // 有进行中的会话时不允许切换陪伴对象
        var cur = app.pomoData.current;
        if (cur && (cur.phase === 'focus' || cur.phase === 'short' || cur.phase === 'long' || cur.phase === 'ending')) {
            app.pomoToast('这次专注结束后再换人吧');
            return;
        }
        app.pomoActiveCharId = roleId;
        app.pomoRenderCharRow();
        app.pomoRender();
    },

    pomoDayKey: function(ts) {
        var d = new Date(ts || Date.now());
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    },

    pomoNowText: function() {
        var d = new Date();
        var wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' 周' + wk;
    },

    pomoRender: function() {
        var body = $('pm-body'); if (!body) return;
        var d = app.pomoEnsureData();
        var cur = d.current;
        if (cur && (cur.phase === 'focus' || cur.phase === 'short' || cur.phase === 'long' || cur.phase === 'ending' || cur.phase === 'ready')) {
            body.innerHTML = app.pomoRenderSession(cur);
        } else {
            body.innerHTML = app.pomoRenderSetup();
        }
    },

    pomoRenderSetup: function() {
        var d = app.pomoData;
        var s = d.settings;
        var dayKey = app.pomoDayKey();
        var today = d.stats.days[dayKey] || { min: 0, pomos: 0 };

        if (app.pomoTab === 'stats') {
            var hist = d.history.slice().reverse();
            var histHtml = hist.length ? hist.map(function(h) {
                var dateStr = h.date ? String(h.date).slice(5) : '';
                var resLabel = { completed: '完成', partial: '部分完成', abandoned: '提前结束' }[h.result] || h.result;
                return '<div class="pm-hist-item"><div class="pm-hist-top"><span>' + esc(h.goal || '未命名专注') + '</span><span style="color:var(--text-sub);font-size:12px;">' + dateStr + ' · ' + resLabel + '</span></div><div class="pm-hist-sub">完成 ' + h.pomos + ' 个番茄 · ' + h.focusMin + ' 分钟' + (h.savedMemory ? ' · 已记入记忆' : '') + '</div></div>';
            }).join('') : '<div class="pm-empty">还没有专注记录</div>';
            return '<div class="pm-tabs"><div class="pm-tab" onclick="app.pomoSwitchTab(\'session\')">本次</div><div class="pm-tab on" onclick="app.pomoSwitchTab(\'stats\')">历史</div></div>' +
                '<div class="pm-card"><div style="font-size:13px;font-weight:600;color:var(--text-main);margin-bottom:6px;">累计</div>' +
                '<div class="pm-stats"><div class="pm-stat"><div class="v">' + d.stats.totalPomos + '</div><div class="k">总番茄</div></div>' +
                '<div class="pm-stat"><div class="v">' + d.stats.totalFocusMin + '</div><div class="k">总分钟</div></div>' +
                '<div class="pm-stat"><div class="v">' + (d.stats.streak || 0) + '</div><div class="k">连续天数</div></div></div></div>' +
                '<div class="pm-card" style="padding:14px 18px;">' + histHtml + '</div>';
        }

        return '<div class="pm-tabs"><div class="pm-tab on" onclick="app.pomoSwitchTab(\'session\')">本次</div><div class="pm-tab" onclick="app.pomoSwitchTab(\'stats\')">历史</div></div>' +
            '<div class="pm-card">' +
                '<div class="pm-setup-goal">这次想完成什么？</div>' +
                '<input id="pm-goal-input" class="pm-input" type="text" maxlength="60" placeholder="填写本次专注要完成的事">' +
                '<div class="pm-dur">' +
                    '<div class="pm-dur-item"><div class="v">' + s.focus + '</div><div class="k">专注(分)</div></div>' +
                    '<div class="pm-dur-item"><div class="v">' + s.shortBreak + '</div><div class="k">短休(分)</div></div>' +
                    '<div class="pm-dur-item"><div class="v">' + s.longBreak + '</div><div class="k">长休(分)</div></div>' +
                '</div>' +
                '<button class="pm-btn" onclick="app.pomoStart()">开始专注</button>' +
            '</div>' +
            '<div class="pm-card"><div class="pm-setup-goal">今天</div>' +
                '<div class="pm-stats"><div class="pm-stat"><div class="v">' + today.pomos + '</div><div class="k">今日番茄</div></div>' +
                '<div class="pm-stat"><div class="v">' + today.min + '</div><div class="k">今日分钟</div></div>' +
                '<div class="pm-stat"><div class="v">' + (d.stats.streak || 0) + '</div><div class="k">连续天数</div></div></div>' +
                '<div style="font-size:11px;color:var(--text-sub);margin-top:12px;line-height:1.6;">专注时他会安静陪你；戳一下头像，他会简短回应，再把你推回正事。</div>' +
            '</div>';
    },

    pomoSwitchTab: function(t) { app.pomoTab = t; app.pomoRender(); },

    pomoRenderSession: function(cur) {
        var role = app.roles.find(function(r) { return r.id === cur.roleId; });
        var roleName = role ? role.name : '';
        var avHtml = app.pomoAvatarHtml(role);
        var phaseLabel = { focus: '专注中', short: '短休息', long: '长休息', ending: '已结束', ready: '准备继续' }[cur.phase] || '';
        var tapAttr = (cur.phase === 'focus') ? 'onclick="app.pomoPoke()"' : '';
        var R = 100, C = 2 * Math.PI * R;
        var now = Date.now();
        var remain = Math.max(0, Math.ceil((cur.endsAt - now) / 1000));
        var frac = cur.durationSec ? Math.max(0, Math.min(1, (cur.endsAt - now) / (cur.durationSec * 1000))) : 0;
        var offset = C * (1 - frac);
        var mm = ('0' + Math.floor(remain / 60)).slice(-2);
        var ss = ('0' + (remain % 60)).slice(-2);

        var controls = '';
        if (cur.phase === 'focus') {
            controls = '<div class="pm-poke-hint" style="text-align:center;">点他一下 · 已完成 ' + cur.pomosDone + ' 个番茄</div>' +
                '<button class="pm-btn ghost" onclick="app.pomoStopSession()">结束这次专注</button>';
        } else if (cur.phase === 'short' || cur.phase === 'long') {
            controls = '<div class="pm-poke-hint" style="text-align:center;">休息一下，放松眼睛</div>';
        } else if (cur.phase === 'ready') {
            controls = '<button class="pm-btn" onclick="app.pomoNextFocus()">开始下一个专注</button>' +
                '<button class="pm-btn ghost" onclick="app.pomoAskEnd()">结束并记录</button>';
        } else if (cur.phase === 'ending') {
            controls = '<div id="pm-end-slot"></div>';
        }

        return '<div class="pm-card">' +
            '<div style="text-align:center;font-size:13px;color:var(--text-sub);margin-bottom:2px;">' + esc(cur.goal || '专注') + '</div>' +
            '<div class="pm-timer-wrap">' +
                '<div class="pm-ring">' +
                    '<svg width="230" height="230" viewBox="0 0 230 230"><circle class="track" cx="115" cy="115" r="100"></circle>' +
                    '<circle class="prog" id="pm-ring-prog" cx="115" cy="115" r="100" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"></circle></svg>' +
                    '<div class="pm-ring-center">' +
                        '<div class="pm-ring-av" id="pm-ring-av" ' + tapAttr + '>' + avHtml + '</div>' +
                        '<div class="pm-time" id="pm-time">' + mm + ':' + ss + '</div>' +
                        '<div class="pm-phase">' + phaseLabel + ' · ' + esc(roleName) + '</div>' +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div class="pm-poke" id="pm-poke-list"></div>' +
            controls +
            '</div>';
    },

    pomoAvatarHtml: function(role) {
        if (!role) return '';
        if (role.avatar && role.avatar.startsWith('img_')) {
            return '<img src="" data-imgid="' + role.avatar + '" style="display:none;" onerror="this.style.display=\'none\'"><span style="font-size:22px;">' + esc(role.name.charAt(0)) + '</span>';
        }
        if (role.avatar) return '<img src="' + role.avatar + '">';
        return '<span style="font-size:22px;">' + esc(role.name.charAt(0)) + '</span>';
    },

    pomoStartTimer: function() {
        app.pomoStopTimer();
        app._pomoTimer = setInterval(app.pomoTick, 1000);
    },
    pomoStopTimer: function() {
        if (app._pomoTimer) { clearInterval(app._pomoTimer); app._pomoTimer = null; }
    },
    pomoTick: function() {
        var cur = app.pomoData.current;
        if (!cur) { app.pomoStopTimer(); return; }
        if (Date.now() >= cur.endsAt) {
            if (cur.phase === 'focus') {
                app.pomoStopTimer();
                cur.pomosDone = (cur.pomosDone || 0) + 1;
                app.pomoRecordFocus(cur.durationSec);
                app.pomoOnFocusComplete(cur);
            } else if (cur.phase === 'short' || cur.phase === 'long') {
                app.pomoStopTimer();
                app.pomoOnBreakComplete(cur);
            }
            return;
        }
        app.pomoUpdateRing(cur);
    },
    pomoUpdateRing: function(cur) {
        var prog = $('pm-ring-prog'), timeEl = $('pm-time');
        var R = 100, C = 2 * Math.PI * R;
        var now = Date.now();
        var remain = Math.max(0, Math.ceil((cur.endsAt - now) / 1000));
        var frac = cur.durationSec ? Math.max(0, Math.min(1, (cur.endsAt - now) / (cur.durationSec * 1000))) : 0;
        if (prog) prog.style.strokeDashoffset = (C * (1 - frac)).toFixed(2);
        if (timeEl) {
            var mm = ('0' + Math.floor(remain / 60)).slice(-2);
            var ss = ('0' + (remain % 60)).slice(-2);
            timeEl.innerText = mm + ':' + ss;
        }
    },

    pomoRecordFocus: function(sec) {
        var st = app.pomoData.stats;
        var dk = app.pomoDayKey();
        var day = st.days[dk] || { min: 0, pomos: 0 };
        var addMin = Math.round(sec / 60);
        day.min += addMin; day.pomos += 1;
        st.days[dk] = day;
        st.totalFocusMin += addMin;
        st.totalPomos += 1;
        if (st.lastDay !== dk) {
            var prev = app.pomoDayKey(Date.now() - 86400000);
            st.streak = (st.lastDay === prev) ? (st.streak || 0) + 1 : 1;
            st.lastDay = dk;
        }
    },

    pomoStart: function() {
        var roleId = app.pomoActiveCharId;
        if (!roleId) { app.pomoToast('先选一个陪伴的角色'); return; }
        var goalEl = $('pm-goal-input');
        var goal = goalEl ? (goalEl.value || '').trim() : '';
        var focusSec = app.pomoData.settings.focus * 60;
        var now = Date.now();
        app.pomoData.current = {
            id: 'pomo_' + now + '_' + Math.random().toString(36).substr(2, 5),
            roleId: roleId,
            goal: goal,
            phase: 'focus',
            startedAt: now,
            endsAt: now + focusSec * 1000,
            durationSec: focusSec,
            pomosDone: 0,
            pokeLog: []
        };
        app.pomoRender();
        app.pomoStartTimer();
        // 开场他说一句
        app.pomoSay('start');
    },

    pomoOnFocusComplete: function(cur) {
        var isLong = (cur.pomosDone % app.pomoData.settings.longEvery === 0);
        var durMin = isLong ? app.pomoData.settings.longBreak : app.pomoData.settings.shortBreak;
        var now = Date.now();
        cur.phase = isLong ? 'long' : 'short';
        cur.startedAt = now;
        cur.endsAt = now + durMin * 60 * 1000;
        cur.durationSec = durMin * 60;
        app.pomoRender();
        app.pomoStartTimer();
        app.pomoSay('break');
    },

    pomoOnBreakComplete: function(cur) {
        cur.phase = 'ready';
        cur.durationSec = 0;
        app.pomoRender();
    },

    pomoNextFocus: function() {
        var cur = app.pomoData.current;
        var focusSec = app.pomoData.settings.focus * 60;
        var now = Date.now();
        cur.phase = 'focus';
        cur.startedAt = now;
        cur.endsAt = now + focusSec * 1000;
        cur.durationSec = focusSec;
        app.pomoRender();
        app.pomoStartTimer();
    },

    pomoPoke: function() {
        var cur = app.pomoData.current;
        if (!cur || cur.phase !== 'focus') return;
        if (cur._poking) return;
        cur._poking = true;
        var role = app.roles.find(function(r) { return r.id === cur.roleId; });
        if (!role) { cur._poking = false; return; }
        var list = $('pm-poke-list');
        if (!list) { cur._poking = false; return; }
        var bubble = document.createElement('div');
        bubble.className = 'pm-poke-bubble';
        bubble.innerHTML = '<span class="pm-say-text"></span><span class="cur"></span>';
        list.appendChild(bubble);
        var textSpan = bubble.querySelector('.pm-say-text');
        var curSpan = bubble.querySelector('.cur');

        var system = app.pomoBuildSystem(role, 'poke', cur);
        var messages = [{ role: 'system', content: system }, { role: 'user', content: '（戳了戳你）' }];
        var cfg = app.config;
        var full = '';
        app.requestTextAPIStream(cfg, {
            method: 'POST',
            headers: {},
            body: JSON.stringify({ model: cfg.model, messages: messages, temperature: 0.85 })
        }, function(delta, f) {
            full = f;
            if (textSpan) textSpan.textContent = f;
            app.pomoScrollDown();
        }).then(function() {
            if (curSpan) curSpan.remove();
            cur._poking = false;
            cur.pokeLog.push({ ts: Date.now(), text: full });
        }).catch(function(e) {
            if (curSpan) curSpan.remove();
            if (textSpan) textSpan.textContent = '（他没在，稍后再试）';
            cur._poking = false;
        });
    },

    pomoSay: function(kind) {
        var cur = app.pomoData.current;
        if (!cur) return;
        var role = app.roles.find(function(r) { return r.id === cur.roleId; });
        if (!role) return;
        var list = $('pm-poke-list');
        if (!list) return;
        var bubble = document.createElement('div');
        bubble.className = 'pm-poke-bubble';
        bubble.innerHTML = '<span class="pm-say-text"></span><span class="cur"></span>';
        list.appendChild(bubble);
        var textSpan = bubble.querySelector('.pm-say-text');
        var curSpan = bubble.querySelector('.cur');

        var system = app.pomoBuildSystem(role, kind, cur);
        var userText = {
            start: '（她准备开始专注）',
            break: '（她完成了一个番茄，开始休息）',
            end: '（她准备结束这次专注）'
        }[kind];
        var messages = [{ role: 'system', content: system }, { role: 'user', content: userText }];
        var cfg = app.config;
        var full = '';
        app.requestTextAPIStream(cfg, {
            method: 'POST',
            headers: {},
            body: JSON.stringify({ model: cfg.model, messages: messages, temperature: 0.85 })
        }, function(delta, f) {
            full = f;
            if (textSpan) textSpan.textContent = f;
            app.pomoScrollDown();
        }).then(function() {
            if (curSpan) curSpan.remove();
            cur.pokeLog.push({ ts: Date.now(), text: full });
        }).catch(function() {
            if (curSpan) curSpan.remove();
            if (textSpan && !textSpan.textContent) { if (bubble.parentNode) bubble.parentNode.removeChild(bubble); }
        });
    },

    pomoScrollDown: function() {
        var body = $('pm-body');
        if (body) body.scrollTop = body.scrollHeight;
    },

    pomoStopSession: function() {
        var cur = app.pomoData.current;
        if (!cur) return;
        app.pomoStopTimer();
        cur.phase = 'ending';
        app.pomoRender();
        app.pomoShowEndOptions();
        app.pomoSay('end');
    },
    pomoAskEnd: function() {
        var cur = app.pomoData.current;
        if (!cur) return;
        app.pomoStopTimer();
        cur.phase = 'ending';
        app.pomoRender();
        app.pomoShowEndOptions();
        app.pomoSay('end');
    },
    pomoShowEndOptions: function() {
        var slot = $('pm-end-slot');
        if (!slot) return;
        slot.innerHTML =
            '<div style="font-size:12px;color:var(--text-sub);margin:10px 0 6px;">今天完成得怎么样？</div>' +
            '<button class="pm-btn" onclick="app.pomoFinalize(\'completed\')">完成了</button>' +
            '<button class="pm-btn ghost" onclick="app.pomoFinalize(\'partial\')">完成了一部分</button>' +
            '<button class="pm-btn ghost" onclick="app.pomoFinalize(\'abandoned\')">提前结束</button>' +
            '<label style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:12px;color:var(--text-sub);cursor:pointer;"><input type="checkbox" id="pm-remember" style="accent-color:var(--text-main);">记住这次陪伴</label>';
    },

    pomoFinalize: function(result) {
        var d = app.pomoData;
        var cur = d.current;
        if (!cur) return;
        var remember = (function() { var el = $('pm-remember'); return el && el.checked; })();
        var role = app.roles.find(function(r) { return r.id === cur.roleId; });
        var focusMin = cur.pomosDone * app.pomoData.settings.focus;
        var entry = {
            id: cur.id,
            roleId: cur.roleId,
            goal: cur.goal || '未命名专注',
            date: app.pomoDayKey(),
            pomos: cur.pomosDone,
            focusMin: focusMin,
            result: result,
            savedMemory: false
        };
        if (remember) {
            var c = app._ceGetCharacter(cur.roleId);
            var score = c && c.affection ? c.affection.score : 25;
            var stage = c && c.affection ? app._ceAffectionStageOf(c.affection.score) : '陌生';
            var resLabel = { completed: '完成', partial: '部分完成', abandoned: '提前结束' }[result];
            var memText = '【陪伴记录】' + entry.date + '，我陪你完成了一次专注：目标「' + entry.goal + '」，共 ' + cur.pomosDone + ' 个番茄、约 ' + focusMin + ' 分钟，结果：' + resLabel + '。当时我们的关系：' + stage + '（感情浓度 ' + score + '）。';
            app._ceRuntimeAddLongTermMemory(cur.roleId, memText, 'important_event', 'pomo', { importance: 55 });
            entry.savedMemory = true;
        }
        d.history.push(entry);
        d.current = null;
        app.pomoTab = 'session';
        app.pomoRender();
        app.saveAll();
        if (remember) app.pomoToast('已把这次陪伴记进他的记忆');
    },

    pomoBuildSystem: function(role, kind, cur) {
        var c = app._ceGetCharacter(role.id) || {};
        var p = c.profile || {};
        var lines = [];
        lines.push('现在时间：' + app.pomoNowText());
        var base = [];
        if (p.intro) base.push(p.intro);
        if (p.basicInfo) base.push(p.basicInfo);
        if (c.personality && c.personality.raw) base.push(c.personality.raw);
        if (base.length) lines.push('【你是谁】\n' + base.join('\n'));
        if (c.speechStyle && c.speechStyle.raw) lines.push('【你怎么说话】\n' + c.speechStyle.raw);
        if (c.affection) {
            lines.push('【你们的关系】' + app._ceAffectionStageOf(c.affection.score) + '，感情浓度 ' + Math.round(c.affection.score) + '/100，趋势：' + (c.affection.trend || '稳定'));
        }
        if (c.state && c.state.mood) {
            var moodLine = '你现在的心情：' + c.state.mood;
            if (c.state.innerThought) moodLine += '；内心：' + c.state.innerThought;
            lines.push(moodLine);
        }
        // 场景
        var elapsedMin = cur ? Math.round((Date.now() - cur.startedAt) / 60000) : 0;
        var instr = {
            poke: '你正在安静地陪她专注（目标：' + (cur.goal || '手头的事') + '，已进行约 ' + elapsedMin + ' 分钟，完成 ' + (cur.pomosDone || 0) + ' 个番茄）。她刚戳了戳你。用 1-2 句、最多 30 字回应：符合你的语气，给一点陪伴，然后轻轻把她推回正事。不要展开新话题，不要提问。',
            start: '她要开始一段专注，目标是「' + (cur ? cur.goal : '') + '」。用 1 句、不超过 25 字：符合你的语气，安静地表示你在，让她安心开始，不要啰嗦。',
            break: '她刚完成一个专注番茄（本次已完成 ' + (cur ? cur.pomosDone : 0) + ' 个）。用 1-2 句、不超过 35 字：符合你的语气，肯定她，让她放松休息，不要催她。',
            end: '她要结束这次专注了。用 1 句、不超过 25 字：符合你的语气，温和地问问她今天完成得怎么样。'
        }[kind];
        lines.push('【此刻场景】\n' + instr);
        lines.push('只输出你要说的话，不要任何括号动作、旁白或解释。');
        return lines.join('\n\n');
    },

    pomoOpenSettings: function() {
        var s = app.pomoData.settings;
        var html = '<div style="display:flex;flex-direction:column;gap:14px;">' +
            app.pomoSettingRow('专注时长', 'pm-set-focus', s.focus, 5, 90) +
            app.pomoSettingRow('短休息', 'pm-set-short', s.shortBreak, 1, 30) +
            app.pomoSettingRow('长休息', 'pm-set-long', s.longBreak, 5, 60) +
            app.pomoSettingRow('每几个番茄长休', 'pm-set-every', s.longEvery, 2, 8) +
            '</div>';
        var mask = $('p-modal-mask');
        $('p-modal-title').innerText = '专注时长（分钟）';
        $('p-modal-body').innerHTML = html;
        $('p-btn-cancel').style.display = 'block';
        var btn = $('p-btn-confirm');
        btn.innerText = '保存'; btn.style.display = 'block';
        btn.onclick = function() {
            function gv(id, def) { var el = $(id); return el ? Math.max(1, parseInt(el.value) || def) : def; }
            app.pomoData.settings.focus = gv('pm-set-focus', 25);
            app.pomoData.settings.shortBreak = gv('pm-set-short', 5);
            app.pomoData.settings.longBreak = gv('pm-set-long', 15);
            app.pomoData.settings.longEvery = gv('pm-set-every', 4);
            app.closeModal(mask);
            app.saveAll();
            app.pomoRender();
        };
        app.openModal(mask);
    },
    pomoSettingRow: function(label, id, val, min, max) {
        return '<div><div style="font-size:12px;color:var(--text-sub);margin-bottom:6px;">' + label + '</div>' +
            '<div style="display:flex;align-items:center;gap:12px;">' +
            '<button type="button" onclick="app.pomoStep(\'' + id + '\',-1,' + min + ',' + max + ')" style="width:34px;height:34px;border-radius:10px;border:1px solid var(--border-light);background:var(--bg-container);color:var(--text-main);font-size:18px;cursor:pointer;">−</button>' +
            '<input id="' + id + '" type="number" value="' + val + '" min="' + min + '" max="' + max + '" style="flex:1;text-align:center;background:var(--bg-container);border:1px solid var(--border-light);border-radius:10px;padding:9px;font-size:15px;color:var(--text-main);outline:none;">' +
            '<button type="button" onclick="app.pomoStep(\'' + id + '\',1,' + min + ',' + max + ')" style="width:34px;height:34px;border-radius:10px;border:1px solid var(--border-light);background:var(--bg-container);color:var(--text-main);font-size:18px;cursor:pointer;">＋</button>' +
            '</div></div>';
    },
    pomoStep: function(id, delta, min, max) {
        var el = $(id); if (!el) return;
        var v = (parseInt(el.value) || 0) + delta;
        v = Math.max(min, Math.min(max, v));
        el.value = v;
    },

    pomoToast: function(msg) {
        var t = document.createElement('div');
        t.textContent = msg;
        t.style.cssText = 'position:absolute;left:50%;top:18%;transform:translateX(-50%);background:rgba(0,0,0,.78);color:#fff;font-size:13px;padding:9px 18px;border-radius:12px;z-index:9999;pointer-events:none;';
        document.body.appendChild(t);
        setTimeout(function() { t.remove(); }, 1800);
    },

    scriptRenderCharRow() {
        var chars = app.tracesGetChars(); var row = $('script-char-row'); if (!row) return;
        if (chars.length === 0) { row.innerHTML = ''; return; }
        if (!app.scriptActiveCharId || !chars.find(function(c) { return c.id === app.scriptActiveCharId; })) app.scriptActiveCharId = chars[0].id;
        row.innerHTML = chars.map(function(c) { var avatar; if (c.avatar && c.avatar.startsWith('img_')) { avatar = '<img src="" data-imgid="' + c.avatar + '" style="width:100%;height:100%;object-fit:cover;display:none;" onerror="this.style.display=\'none\'"><span style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:18px;color:var(--text-main);font-weight:500;">' + esc(c.name.charAt(0)) + '</span>'; } else if (c.avatar) { avatar = '<img src="' + c.avatar + '" style="width:100%;height:100%;object-fit:cover;">'; } else { avatar = c.name.charAt(0); } var opacity = c.id === app.scriptActiveCharId ? '1' : '0.4'; var border = c.id === app.scriptActiveCharId ? '2px solid var(--text-main)' : '1px solid var(--border-light)'; return '<div onclick="app.scriptSelectChar(' + c.id + ')" style="display:flex;flex-direction:column;align-items:center;gap:6px;cursor:pointer;opacity:' + opacity + ';transition:opacity 0.2s;flex-shrink:0;"><div style="width:52px;height:52px;border-radius:50%;background:var(--bg-card);display:flex;justify-content:center;align-items:center;font-size:18px;color:var(--text-main);font-weight:500;border:' + border + ';overflow:hidden;">' + avatar + '</div><div style="font-size:11px;color:var(--text-main);font-weight:500;">' + esc(c.name) + '</div></div>'; }).join('');
        row.querySelectorAll('img[data-imgid]').forEach(function(img) {
            var imgId = img.getAttribute('data-imgid');
            if (imgId) app.imageDB.get(imgId).then(function(data) { if (data) { img.src = data; img.style.display = 'block'; var ph = img.parentElement; if (ph && ph.querySelector('span')) ph.querySelector('span').style.display = 'none'; } }).catch(function() {});
        });
        app.scriptRenderAlbum();
    },
    scriptSelectChar(roleId) { app.scriptActiveCharId = roleId; app.scriptRenderCharRow(); },
    scriptRenderAlbum() {
        if (!app.scriptActiveCharId) return;
        var container = $('script-album-container'); if (!container) return;
        var data = app.scriptGetCharData(app.scriptActiveCharId);
        var stories = data.stories || [];
        var html = '<div class="script-cover-hero" onclick="app.scriptNewStory()"><div class="script-cover-hero-title">我的故事</div><div class="script-cover-hero-sub">从这里，开始他的世界</div><div class="script-cover-hero-plus">＋ 新建</div></div>';
        if (stories.length === 0) {
            html += '<div style="text-align:center;padding:40px 20px;color:var(--text-sub);font-size:13px;">还没有故事，点上方“新建”开始创作吧</div>';
        }
        stories.forEach(function(s, idx) {
            var isIf = s.memoryType === 'if';
            var tag = isIf ? 'IF 线' : '主线';
            var segCount = Array.isArray(s.nodes) ? s.nodes.filter(function(n){return n.type==='ai'||n.type==='article';}).length : 0;
            var d = s.timestamp ? new Date(s.timestamp) : null;
            var dateStr = d ? (d.getFullYear() + '.' + ('0'+(d.getMonth()+1)).slice(-2) + '.' + ('0'+d.getDate()).slice(-2)) : '';
            var cover = isIf
                ? 'linear-gradient(135deg, rgba(214,206,226,.92) 0%, rgba(176,196,214,.85) 100%)'
                : (idx % 2 === 0
                    ? 'linear-gradient(135deg, rgba(176,196,214,.95) 0%, rgba(150,180,210,.9) 100%)'
                    : 'linear-gradient(135deg, rgba(200,214,230,.95) 0%, rgba(180,200,222,.9) 100%)');
            html += '<div class="script-story-card">' +
                '<div class="script-story-cover" style="background:' + cover + '">' +
                    '<div class="script-story-tag ' + (isIf ? 'if' : 'main') + '">' + tag + '</div>' +
                    '<div class="script-story-cover-title">' + esc(s.title || '未命名故事') + '</div>' +
                '</div>' +
                '<div class="script-story-info">' +
                    '<div class="script-story-name">' + esc(s.title || '未命名故事') + '</div>' +
                    '<div class="script-story-progress">' + (segCount > 0 ? '当前进度：' + segCount + ' 段' : '尚未开始') + (dateStr ? ' · ' + dateStr : '') + '</div>' +
                    '<div class="script-story-actions">' +
                        '<button class="script-story-enter" onclick="app.tracesOpenReview(\'' + escJs(s.id) + '\')">进入故事</button>' +
                        '<button class="script-story-del" onclick="event.stopPropagation();app.scriptDeleteStory(\'' + escJs(s.id) + '\')">删除</button>' +
                    '</div>' +
                '</div></div>';
        });
        container.innerHTML = html;
    },
    scriptNewStory() {
        if (!app.scriptActiveCharId) return;
        app.tracesActiveCharId = app.scriptActiveCharId;
        app.editorSource = 'script';
        app.tracesContextMessages = [];
        // 直接进文章编辑器，不要选择"前导剧情"弹窗
        app.tracesStartEditor('article');
    },
    scriptDeleteStory(cardId) {
        if (!confirm('确定删除这个故事吗？')) return;
        var data = app.scriptGetCharData(app.scriptActiveCharId);
        data.stories = (data.stories || []).filter(function(s) { return s.id !== cardId; });
        app.saveAll();
        app.scriptRenderAlbum();
    },

    tracesToggleViewMode() { app.tracesViewMode = (app.tracesViewMode === 'grid') ? 'carousel' : 'grid'; localStorage.setItem('pk_tracesViewMode', app.tracesViewMode); var btn = document.getElementById('traces-view-toggle'); if (btn) btn.innerText = app.tracesViewMode === 'grid' ? '⊟' : '⊞'; app.tracesRenderAlbum(); },

tracesRenderAlbum() {
    if (!app.tracesActiveCharId) return;
    var container = $('traces-album-container');
    if (!container) return;
    var data = app.tracesGetCharData(app.tracesActiveCharId);
    var isGrid = (app.tracesViewMode === 'grid');
    
    var cards = data.cards || [];

    if (isGrid) {
        container.style.display = 'grid';
        container.style.gridTemplateColumns = 'repeat(2, 1fr)';
        container.style.gap = '12px';
        container.style.overflowY = 'auto';
        container.style.overflowX = 'hidden';
        container.style.padding = '16px';
        
        var html = '';
        cards.forEach(function(card, index) {
            html += '<div class="traces-card-item" style="background:var(--bg-container); border:1px solid var(--border-box); border-radius:16px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; min-height:140px; height:auto; box-shadow:var(--shadow-card);">' +
                '<div style="font-size:11px; color:var(--text-light);">' + (card.type === 'chat' ? '对话' : '文章') + '</div>' +
                '<div style="font-size:14px; font-weight:600; color:var(--text-main); margin-top:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + esc((card.title || '')) + '</div>' +
                '<div style="font-size:12px; color:var(--text-sub); margin-top:4px; flex:1; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; padding-left:0;">' + esc((card.summary || '')) + '</div>' +
                '<div style="display:flex; gap:8px; justify-content:flex-end; margin-top:8px;">' +
                '<span style="padding:4px 12px; background:var(--text-main); color:#fff; border-radius:16px; font-size:11px; cursor:pointer;" onclick="app.tracesOpenReview(\'' + escJs(card.id) + '\')">回顾</span>' +
                '<span style="padding:4px 12px; background:var(--bg-box); border-radius:16px; font-size:11px; cursor:pointer;" onclick="app.tracesDeleteCard(\'' + escJs(card.id) + '\')">删除</span>' +
                '</div>' +
                '</div>';
        });
        html += '<div onclick="app.tracesOpenTypeSelect()" style="border:2px dashed var(--border-light); background:transparent; border-radius:16px; display:flex; flex-direction:column; justify-content:center; align-items:center; cursor:pointer; min-height:140px; height:auto;"><div style="font-size:24px; color:var(--text-light);">＋</div><p style="font-size:11px; color:var(--text-sub); margin-top:4px;">新建</p></div>';
        container.innerHTML = html;
    } else {
        container.style.display = 'flex';
        container.style.flexWrap = 'nowrap';
        container.style.gap = '18px';
        container.style.overflowX = 'auto';
        container.style.overflowY = 'hidden';
        container.style.height = 'calc(100% - 130px)';
        container.style.alignItems = 'center';
        container.style.padding = '20px';
        container.style.boxSizing = 'border-box';
        
        var html = '<div onclick="app.tracesOpenTypeSelect()" style="background:var(--bg-box); border:2px dashed var(--border-light); border-radius:24px; display:flex; flex-direction:column; justify-content:center; align-items:center; width:270px; height:420px; color:var(--text-light); cursor:pointer; flex-shrink:0; box-sizing:border-box; backdrop-filter:blur(5px);">' +
            '<div style="font-size:40px; color:var(--text-light); line-height:1;">＋</div>' +
            '<p style="font-size:14px; color:var(--text-sub); margin-top:8px; font-weight:500;">新建瞬息片段</p>' +
            '</div>';

        var limit = app._tracesAlbumLimit || 5;
        var displayCards = cards.slice(0, limit);
        for (var i = 0; i < displayCards.length; i++) {
            var card = displayCards[i];
            var d = new Date(card.timestamp || Date.now());
            var dateStr = d.getFullYear() + '/' + (d.getMonth() + 1).toString().padStart(2, '0') + '/' + d.getDate().toString().padStart(2, '0');
            html += '<div class="traces-card-item" style="background:var(--bg-container); border-radius:24px; padding:20px; width:270px; height:420px; display:flex; flex-direction:column; justify-content:space-between; border:1px solid var(--border-box); box-sizing:border-box; flex-shrink:0; box-shadow:var(--shadow-card);">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; color:var(--text-light); font-weight:500;">' +
                '<span>' + (card.type === 'chat' ? '对话记录' : '文学落笔') + ' · ' + (card.memoryType === 'if' ? 'IF线' : (card.memoryType === 'long' ? '长期' : (card.memoryType === 'short' ? '短期' : '未标记'))) + '</span>' +
                '<span>' + dateStr + '</span>' +
                '</div>' +
                '<div style="font-size:18px; font-weight:bold; margin-top:12px; color:var(--text-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + esc((card.title || '未命名')) + '</div>' +
                '<div style="font-size:14px; color:var(--text-sub); margin-top:8px; flex:1; display:-webkit-box; -webkit-line-clamp:11; -webkit-box-orient:vertical; overflow:hidden; line-height:1.5; text-align:justify;">' + esc((card.summary || '暂无故事摘要')) + '</div>' +
                '<div style="display:flex; gap:10px; justify-content:flex-end; margin-top:15px;">' +
                '<span style="padding:7px 16px; background:var(--text-main); color:#fff; border-radius:14px; font-size:12px; cursor:pointer; font-weight:500; box-shadow:0 2px 6px rgba(0,0,0,0.08);" onclick="app.tracesOpenReview(\'' + escJs(card.id) + '\')">回顾</span>' +
                '<span style="padding:7px 16px; background:var(--bg-box); color:var(--text-main); border-radius:14px; font-size:12px; cursor:pointer; font-weight:500; border:1px solid var(--border-light);" onclick="app.tracesDeleteCard(\'' + escJs(card.id) + '\')">删除</span>' +
                '</div>' +
                '</div>';
        }
        if (cards.length > limit) {
            html += '<div onclick="app._tracesAlbumLimit += 5; app.tracesRenderAlbum();" style="background:var(--bg-box); border:1px dashed var(--border-light); border-radius:24px; display:flex; flex-direction:column; justify-content:center; align-items:center; width:120px; height:420px; color:var(--text-sub); cursor:pointer; flex-shrink:0; box-sizing:border-box; backdrop-filter:blur(5px); font-size:13px; font-weight:500;">' +
            '<div style="margin-bottom:8px;"><svg class="ui-icon" aria-hidden="true"><use href="#ui-swipe"></use></svg></div>滑动加载</div>';
        }
        container.innerHTML = html;
        if (limit === 5) {
            requestAnimationFrame(function() { container.scrollLeft = 0; });
        }
    }
},


    tracesOpenTypeSelect() { app.tracesContextMessages = []; app.editorSource = 'traces'; $('pop-type-overlay').style.display = 'flex'; },
    tracesOpenTypeSelect_step2(mode) { $('pop-type-overlay').style.display = 'none'; if (mode === 'none') { app.tracesStartEditor('chat'); } else { app.tracesRenderContextPicker(); } },

tracesRenderContextPicker: function() {
    var roleId = this.tracesActiveCharId;
    if (!roleId) return;
    var msgs = (this.chats[roleId] || []).filter(function(m) { return !m.sticker && (m.text || m.packet || m.location); });
    if (msgs.length === 0) {
        app.showModal('暂无记录', '该角色还没有聊天记录哦～', '知道啦', function() {
            app.tracesStartEditor('chat');
        });
        return;
    }
    var list = document.getElementById('traces-context-list');
    if (!list) return;
    var html = '<div style="padding:12px 20px;font-size:13px;color:var(--text-sub);">勾选需要作为前置语境的对话记录：</div>';
    for (var i = 0; i < msgs.length; i++) {
        var m = msgs[i];
        var role = this.roles.find(function(r) { return r.id === roleId; });
        var speaker = m.type === 'user' ? (this.user.homeName || '用户') : (role ? app._ceName(role) : '角色');
        var preview = (m.text || '[非文本消息]').substring(0, 80);
        var isChecked = this.tracesContextMessages && this.tracesContextMessages.some(function(cm) { return cm.ts === m.ts; });
        html += '<div class="chat-item" style="cursor:pointer;' + (isChecked ? 'background:var(--bg-box);' : '') + '" data-ts="' + m.ts + '" onclick="app.tracesToggleContextMsg(' + i + ')">' +
            '<div style="width:20px;height:20px;border-radius:50%;border:2px solid ' + (isChecked ? 'var(--accent)' : 'var(--border-light)') + ';margin-right:12px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:12px;">' + (isChecked ? '<svg class="ui-icon ui-icon--compact" aria-hidden="true"><use href="#ui-check"></use></svg>' : '') + '</div>' +
            '<div style="flex:1;min-width:0;"><div style="font-size:13px;color:var(--text-sub);margin-bottom:2px;">' + esc(speaker) + '</div>' +
            '<div style="font-size:14px;color:var(--text-main);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(preview) + '</div></div></div>';
    }
    list.innerHTML = html;
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    document.getElementById('traces-context-view').classList.add('active');
    this.currentView = 'traces-context';
},

tracesToggleContextMsg: function(index) {
    var roleId = app.tracesActiveCharId;
    if (!roleId) return;
    var msgs = (app.chats[roleId] || []).filter(function(m) { return !m.sticker && (m.text || m.packet || m.location); });
    // 直接用正向索引，不要反转
    if (index < 0 || index >= msgs.length) return;
    var msg = msgs[index];
    if (!app.tracesContextMessages) app.tracesContextMessages = [];
    var foundIndex = -1;
    for (var i = 0; i < app.tracesContextMessages.length; i++) {
        if (app.tracesContextMessages[i].ts === msg.ts) {
            foundIndex = i;
            break;
        }
    }
    if (foundIndex === -1) {
        app.tracesContextMessages.push(msg);
    } else {
        app.tracesContextMessages.splice(foundIndex, 1);
    }
    app.tracesRenderContextPicker();
},
    tracesContextBack() { document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); }); $('traces-view').classList.add('active'); app.currentView = 'traces'; $('pop-type-overlay').style.display = 'flex'; },
tracesContextConfirm: async function() { 
    var that = this;
    
    // 显示自定义弹窗（只有取消按钮）
    var mask = document.getElementById('p-modal-mask');
    document.getElementById('p-modal-title').innerText = 'AI 总结';
    document.getElementById('p-modal-body').innerText = '正在分析选中的聊天记录，请稍候...';
    var confirmBtn = document.getElementById('p-btn-confirm');
    confirmBtn.style.display = 'none';
    document.getElementById('p-btn-cancel').innerText = '取消';
    document.getElementById('p-btn-cancel').style.display = 'block';
    var cancelBtn = document.getElementById('p-btn-cancel');
    var originalCancelClick = cancelBtn.onclick;
    cancelBtn.onclick = function() {
        app.closeModal(mask);
        // 退回之前的页面
        document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
        document.getElementById('traces-view').classList.add('active');
        that.currentView = 'traces';
        document.getElementById('pop-type-overlay').style.display = 'flex';
    };
    app.openModal(mask);
    
    // 生成前导剧情的文本摘要
    if (this.tracesContextMessages && this.tracesContextMessages.length > 0) {
        var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; });
        var contextText = '';
        for (var i = 0; i < this.tracesContextMessages.length; i++) {
            var m = this.tracesContextMessages[i];
            var speaker = m.type === 'user' ? (this.user.homeName || '用户') : (role ? app._ceName(role) : '角色');
            contextText += speaker + '：' + (m.text || '[非文本消息]') + '\n';
        }
        
        if (this.config.key) {
            try {
                var summaryPrompt = '请用一段话（100字以内）总结以下对话的核心内容：\n' + contextText;
                var cfg = this.config;
                var response;
                if (cfg.provider === 'deepseek') {
                    var res = await app.requestTextAPI(cfg, {
                        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
                        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: '你是总结助手，输出简洁自然。' }, { role: 'user', content: summaryPrompt }] })
                    });
                    var data = await res.json();
                    response = data.choices[0].message.content;
                } else if (cfg.proxy) {
                    var res2 = await fetch(cfg.proxy, {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: cfg.url + '/chat/completions', model: cfg.model, messages: [{ role: 'system', content: '你是总结助手，输出简洁自然。' }, { role: 'user', content: summaryPrompt }], key: cfg.key })
                    });
                    var data2 = await res2.json();
                    response = data2.choices[0].message.content;
                }
                this.tracesContextSummary = response ? response.trim() : contextText.substring(0, 200);
            } catch(e) {
                this.tracesContextSummary = contextText.substring(0, 200);
            }
        } else {
            this.tracesContextSummary = contextText.substring(0, 200);
        }
    } else {
        this.tracesContextSummary = '';
    }
    
    // 关闭 loading 弹窗
    app.closeModal(mask);
    
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    document.getElementById('traces-view').classList.add('active');
    this.currentView = 'traces';
    app.tracesStartEditor('chat');
},

tracesStartEditor: function(type) {
    // 关闭所有弹窗
    var _pop1 = document.getElementById('pop-type-overlay'); if (_pop1) _pop1.style.display = 'none';
    var _pop2 = document.getElementById('pop-type-step2'); if (_pop2) _pop2.style.display = 'none';
    if (document.getElementById('traces-context-view')) document.getElementById('traces-context-view').classList.remove('active');
    
    this.tracesEditorType = type;
    this.articleBlocks = [];      // 文章存储
    this.tracesEditorStream = [];
    this.tracesTargetedNodeIndex = null;
    this.tracesTargetedDOM = null;

    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return;

    var roleId = this.tracesActiveCharId;
    if (type === 'chat') {
        // 瞬息是独立聊天器：从 tracesChats 读历史，消息一直保留
        var rid = String(roleId);
        var saved = (this.tracesChats && this.tracesChats[rid]) || [];
        this.tracesEditorStream = saved.filter(function(t) { return t.kind !== 'scene'; }).map(function(t) {
            return { type: t.sender === 'me' ? 'user' : 'ai', content: t.text, variants: [t.text], activeVariant: 0 };
        });
        this.dialogueTurns = saved.map(function(t, i) {
            var turn = { id: t.id || ('msg_' + (t.ts || i)), sender: t.sender, text: t.text, kind: t.kind, time: t.time, inviteTs: t.inviteTs, location: t.location, ts: t.ts };
            if (Array.isArray(t.variants)) turn.variants = t.variants.slice();
            if (t.vi != null) turn.vi = t.vi;
            return turn;
        });
        // 有持久化场景条时，不再重复显示顶部临时前置剧情框
        this._hasSceneBar = saved.some(function(t) { return t.kind === 'scene'; });
    } else {
        this.dialogueTurns = [];
        this._hasSceneBar = false;
    }

    var titleEl = document.getElementById('traces-editor-title');
    if (titleEl) titleEl.innerText = type === 'chat' ? '线下见面 · ' + app._ceName(role) : '文章故事 · ' + app._ceName(role);
    var doneBtn = document.querySelector('#traces-editor-view .nav-action-btn[onclick="app.triggerFinalGeneration()"]');
    if (doneBtn) doneBtn.style.display = (type === 'article') ? '' : 'none';
    
    // 显示/隐藏对应视图
    var dialogueView = document.getElementById('dialogueView');
    var articleView = document.getElementById('articleView');
    var centerBox = document.getElementById('centerSummary');
    
    if (type === 'chat') {
        dialogueView.classList.add('active');
        articleView.classList.remove('active');
        document.getElementById('traces-editor-view').classList.remove('article-mode');
        document.getElementById('traces-editor-title').innerText = '对话互动';
        document.getElementById('chatInput').value = '';
        // 恢复暂存的对话：把 turns 重新画出来（不重复 push）
        var scroller = document.getElementById('chatScroller');
        scroller.innerHTML = '';
        (this.dialogueTurns || []).forEach(function(t) {
            if (t.kind === 'scene') {
                app._renderSceneBar(scroller, t);
            } else {
                scroller.appendChild(app._buildBubbleDOM(t.sender, t.text, t.id, { variants: t.variants, vi: t.vi, faved: t.faved }));
            }
        });
        scroller.scrollTop = scroller.scrollHeight;
    } else {
        dialogueView.classList.remove('active');
        articleView.classList.add('active');
        document.getElementById('traces-editor-view').classList.add('article-mode');
        document.getElementById('traces-editor-title').innerText = '文章创作';
        document.getElementById('articleScroller').innerHTML = '';
        document.getElementById('articleInput').value = '';
        this.articleBlocks = [];
        // 恢复未完成的草稿
        var draftKey = 'draft_' + roleId;
        app.tracesDraftCache = JSON.parse(localStorage.getItem('pk_tracesDraftCache') || '{}');
        var draft = app.tracesDraftCache[draftKey];
        if (draft && Array.isArray(draft.blocks)) {
            var self = this;
            draft.blocks.forEach(function(b) {
                self.appendArticleBlock(b.type, b.text, b.id);
            });
            if (Array.isArray(draft.stream)) this.tracesEditorStream = draft.stream.slice();
        }
    }
    
    // 显示前导剧情（可编辑）：若已生成持久化场景条，则不重复显示
    if (!this._hasSceneBar && this.tracesContextSummary && this.tracesContextSummary.length > 0) {
        centerBox.innerHTML = esc(this.tracesContextSummary);
        centerBox.classList.add('show');
    } else {
        centerBox.innerHTML = '';
        centerBox.classList.remove('show');
    }
    
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    document.getElementById('traces-editor-view').classList.add('active');
    this.currentView = 'traces-editor';
    app._updateTracesXpModeBtn();
    this._updateTracesMetaBar();
},


tracesGetAIArticle: async function(guideText, role) {
    if (!app.config.key) {
        app.showModal('提示', '请先在设置中配置 API Key', '确定');
        return '（请先在设置中配置 API Key）';
    }
    // 获取之前的对话历史
    var history = app.tracesEditorStream.filter(function(n) { return n.type !== 'system'; }).slice(-6).map(function(n) {
        return { role: n.type === 'user' ? 'user' : 'assistant', content: n.content };
    });
    // 使用记忆调度器获取完整上下文
    var memoryContext = app.getMemoryContext('traces_article', role, { contextSummary: app.tracesContextSummary });
    var systemPrompt = memoryContext + '\n\n请根据用户的引导诉求，写一段完整的故事或文章（300-800字）。用中文，风格优美自然。直接输出文章内容，不要加任何解释或标签。';
    var msgs = [{ role: 'system', content: systemPrompt }].concat(history);
    msgs.push({ role: 'user', content: guideText });
    try {
        var cfg = app.config;
        // 统一使用 OpenAI 兼容格式
        var res = await app.requestTextAPI(cfg, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
            body: JSON.stringify({ model: cfg.model, messages: msgs })
        });
        var data = await res.json();
        return data.choices[0].message.content || '';
    } catch(e) {
        console.warn(e);
        return '（网络错误，请稍后再试）';
    }
},

_updateTracesMetaBar: function() {
    var bar = document.getElementById('traces-meta-bar');
    if (!bar) return;
    if (this.tracesEditorType !== 'chat') { bar.style.display = 'none'; return; }
    bar.style.display = 'flex';
    var rid = String(this.tracesActiveCharId);
    var saved = (this.tracesChats && this.tracesChats[rid]) || [];
    var scene = null;
    for (var i = saved.length - 1; i >= 0; i--) { if (saved[i].kind === 'scene') { scene = saved[i]; break; } }
    var timeStr = (scene && scene.time) ? scene.time : '';
    if (!timeStr) {
        var d = new Date();
        var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
        timeStr = d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    var timeEl = document.getElementById('traces-meta-time');
    if (timeEl) timeEl.innerText = timeStr;
    var meta = (this.tracesMeta && this.tracesMeta[rid]) || {};
    var loc = (scene && scene.location) || meta.location || '线下见面';
    var locEl = document.getElementById('traces-meta-location');
    if (locEl) locEl.innerText = loc;
},

tracesEditLocation: function() {
    var rid = String(this.tracesActiveCharId);
    var cur = (this.tracesMeta[rid] && this.tracesMeta[rid].location) || '';
    var val = prompt('这次见面的地点（如：海边咖啡馆）', cur);
    if (val === null) return;
    val = (val.trim() || '线下见面');
    if (!this.tracesMeta[rid]) this.tracesMeta[rid] = {};
    this.tracesMeta[rid].location = val;
    var saved = (this.tracesChats && this.tracesChats[rid]) || [];
    for (var i = saved.length - 1; i >= 0; i--) { if (saved[i].kind === 'scene') { saved[i].location = val; break; } }
    this.saveAll();
    this._updateTracesMetaBar();
},

_renderSceneBar: function(scroller, t) {
    var bar = document.createElement('div');
    bar.className = 'traces-scene-bar';
    var timeStr = t.time || '';
    bar.innerHTML = '<div class="traces-scene-title">线下见面' + (timeStr ? ' · ' + esc(timeStr) : '') + '</div>' +
        '<div class="traces-scene-body">' + esc(t.text || '').replace(/\n/g, '<br>') + '</div>';
    scroller.appendChild(bar);
},

// 把当前对话（含场景条）同步回持久化 tracesChats
_syncTracesChats: function() {
    if (!this.tracesActiveCharId || this.tracesEditorType !== 'chat') return;
    var rid = String(this.tracesActiveCharId);
    var arr = (this.dialogueTurns || []).map(function(t) {
        var m = { id: t.id, sender: t.sender, text: t.text, ts: t.ts || Date.now() };
        if (t.kind) m.kind = t.kind;
        if (t.time) m.time = t.time;
        if (t.inviteTs) m.inviteTs = t.inviteTs;
        if (t.location) m.location = t.location;
        if (Array.isArray(t.variants)) m.variants = t.variants.slice();
        if (t.vi != null) m.vi = t.vi;
        return m;
    });
    this.tracesChats[rid] = arr;
    this.saveAll();
},

// 瞬息消息气泡下方操作：收藏 / 重写 / 重说 / 删除
tracesMsgAction: function(fn, sender, id) {
    this.currentEditorTargetId = id;
    this.currentEditorTargetType = sender === 'me' ? 'me' : 'ai';
    if (fn === 'edit') {
        this.editEditorNode();
    } else if (fn === 'regen') {
        this.regenerateEditorNode();
    } else if (fn === 'del') {
        var self = this;
        this.showModal('删除这条消息', '删除后无法恢复，确定吗？', '删除', function() {
            self.deleteEditorNode();
            self._syncTracesChats();
        });
    } else if (fn === 'collect') {
        var turn = (this.dialogueTurns || []).find(function(t) { return t.id === id; });
        if (!turn) return;
        turn.faved = !turn.faved;
        var rid = String(this.tracesActiveCharId);
        var saved = this.tracesChats[rid] || [];
        var savedM = saved.find(function(m){return m.id===id;});
        if (savedM) savedM.faved = turn.faved;
        // 更新星星图标
        var wrapper = document.getElementById(id);
        if (wrapper) {
            var starBtn = wrapper.querySelector('.traces-msg-act');
            // 第一个按钮是收藏（在 chat 里 collect 是第一个）
            var acts = wrapper.querySelectorAll('.traces-msg-act');
            if (acts[0]) acts[0].innerHTML = app._svgIcon(turn.faved ? 'star-fill' : 'star');
        }
        if (turn.faved) {
            var who = turn.sender === 'me' ? '用户' : this._ceName(this.tracesActiveCharId);
            this._ceRuntimeAddLongTermMemory(this.tracesActiveCharId, '线下见面时，' + who + '：' + turn.text, 'important_event', 'traces', { importance: 80 });
            this._flash('已收藏');
        } else {
            this._flash('已取消收藏');
        }
        this._syncTracesChats();
    }
},

// 构建气泡+操作按钮的 DOM（不push、不持久化），供新消息和历史恢复复用
// opts: { variants:[...], vi:number } 仅 AI 重说多版本时使用
_buildBubbleDOM: function(sender, text, id, opts) {
    opts = opts || {};
    var wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper ' + sender;
    wrapper.id = id;

    var bubbleCol = document.createElement('div');
    bubbleCol.className = 'traces-bubble-col';
    var bubble = document.createElement('div');
    bubble.className = 'chat-bubble ' + sender;
    bubble.innerHTML = this.tracesParseInline(text);
    bubbleCol.appendChild(bubble);

    if (sender === 'ai') {
        var av = document.createElement('img');
        av.className = 'traces-avatar';
        var role = this.roles.find(function(r){return r.id===this.tracesActiveCharId;}.bind(this));
        var avatarUrl = '';
        if (role) {
            if (role.avatar && role.avatar.indexOf('img_')===0 && this.imageDB) {
                avatarUrl = this.imageDB.get(role.avatar) || '';
            } else if (role.avatar) {
                avatarUrl = role.avatar;
            }
        }
        if (avatarUrl) {
            av.src = avatarUrl;
            av.onerror = function(){ av.style.display='none'; };
        } else {
            av.removeAttribute('src');
            av.style.background = 'linear-gradient(145deg,#c8d6e5,#a8b8cc)';
            av.style.display='flex'; av.style.alignItems='center'; av.style.justifyContent='center';
            av.style.color='#fff'; av.style.fontSize='14px'; av.style.fontWeight='600';
            var ph = document.createElement('span');
            ph.innerText = (role && role.name) ? role.name.charAt(0) : '?';
            av.appendChild(ph);
        }
        wrapper.appendChild(av);
        wrapper.appendChild(bubbleCol);
    } else {
        wrapper.appendChild(bubbleCol);
    }

    // AI 多版本切换条（‹ 2/3 ›）
    var variants = Array.isArray(opts.variants) ? opts.variants : null;
    var vi = (opts.vi != null) ? opts.vi : 0;
    if (sender === 'ai' && variants && variants.length > 1) {
        var switcher = document.createElement('div');
        switcher.className = 'traces-variant-bar';
        var prev = document.createElement('button');
        prev.className = 'traces-variant-btn' + (vi <= 0 ? ' disabled' : '');
        prev.innerText = '‹';
        if (vi > 0) prev.onclick = function() { app.tracesSwitchVariant(id, -1); };
        var label = document.createElement('span');
        label.className = 'traces-variant-label';
        label.innerText = (vi + 1) + ' / ' + variants.length;
        var next = document.createElement('button');
        next.className = 'traces-variant-btn' + (vi >= variants.length - 1 ? ' disabled' : '');
        next.innerText = '›';
        if (vi < variants.length - 1) next.onclick = function() { app.tracesSwitchVariant(id, 1); };
        switcher.appendChild(prev);
        switcher.appendChild(label);
        switcher.appendChild(next);
        wrapper.appendChild(switcher);
    }

    var actions = document.createElement('div');
    actions.className = 'traces-msg-actions';
    var actDefs = [
        { icon: opts.faved ? 'star-fill' : 'star', label: '收藏', fn: 'collect' },
        { icon: 'edit', label: '重写', fn: 'edit' }
    ];
    if (sender === 'ai') actDefs.push({ icon: 'regen', label: '重说', fn: 'regen' });
    actDefs.push({ icon: 'trash', label: '删除', fn: 'del' });
    actDefs.forEach(function(d) {
        var b = document.createElement('button');
        b.className = 'traces-msg-act';
        b.title = d.label;
        b.innerHTML = app._svgIcon(d.icon);
        b.onclick = (function(fn, sid, stype) {
            return function() { app.tracesMsgAction(fn, stype, sid); };
        })(d.fn, id, sender);
        actions.appendChild(b);
    });
    bubbleCol.appendChild(actions);
    return wrapper;
},

// 用某条 turn 的当前数据重渲染该气泡（切换版本/重说后调用）
_refreshBubble: function(turn) {
    var old = document.getElementById(turn.id);
    if (!old) return;
    var neo = this._buildBubbleDOM(turn.sender, turn.text, turn.id, { variants: turn.variants, vi: turn.vi, faved: turn.faved });
    old.parentNode.replaceChild(neo, old);
    var scroller = document.getElementById('chatScroller');
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
},

// 切换某条 AI 回复的版本（dir=-1前 / +1后）
tracesSwitchVariant: function(id, dir) {
    var turn = (this.dialogueTurns || []).find(function(t) { return t.id === id; });
    if (!turn || !Array.isArray(turn.variants)) return;
    var n = turn.variants.length;
    var vi = (turn.vi || 0) + dir;
    if (vi < 0 || vi >= n) return;
    turn.vi = vi;
    turn.text = turn.variants[vi];
    this._refreshBubble(turn);
    this._syncTracesChats();
},

appendChatBubble: function(sender, text, id, opts) {
    opts = opts || {};
    var scroller = document.getElementById('chatScroller');
    if (!scroller) return;
    // AI 消息默认带一个版本，重说会往 variants 追加
    var variants = Array.isArray(opts.variants) ? opts.variants : (sender === 'ai' ? [text] : null);
    var vi = (opts.vi != null) ? opts.vi : 0;
    scroller.appendChild(this._buildBubbleDOM(sender, text, id, { variants: variants, vi: vi, faved: opts && opts.faved }));

    if (!this.dialogueTurns) this.dialogueTurns = [];
    var turn = { id: id, sender: sender, text: text };
    if (variants) { turn.variants = variants.slice(); turn.vi = vi; }
    this.dialogueTurns.push(turn);
    // 瞬息对话持久化：直接存到 tracesChats，退出不丢（带稳定id，编辑/删除可同步）
    if (this.tracesActiveCharId && this.tracesEditorType === 'chat') {
        var rid = String(this.tracesActiveCharId);
        if (!this.tracesChats[rid]) this.tracesChats[rid] = [];
        var rec = { id: id, ts: Date.now(), sender: sender, text: text };
        if (variants) { rec.variants = variants.slice(); rec.vi = vi; }
        this.tracesChats[rid].push(rec);
        this.saveAll();
    }
    scroller.scrollTop = scroller.scrollHeight;
},

sendDialogueTurn: function() {
    var input = document.getElementById('chatInput');
    var val = input.value.trim();
    if (!val) return;

    var myId = 'msg_' + Date.now();
    this.appendChatBubble('me', val, myId);
    input.value = '';
    input.style.height = '38px';

    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return;

    // 收集最近对话作为上下文（场景条不作为角色台词，单独作为场景背景）
    var sceneTurns = (this.dialogueTurns || []).filter(function(t) { return t.kind === 'scene'; });
    var sceneCtx = sceneTurns.length ? sceneTurns[sceneTurns.length - 1].text : '';
    var _ridCtx = String(this.tracesActiveCharId);
    var _metaCtx = (this.tracesMeta && this.tracesMeta[_ridCtx]) || {};
    var _locCtx = _metaCtx.location || (sceneTurns.length ? (sceneTurns[sceneTurns.length - 1].location || '') : '');
    if (_locCtx && _locCtx !== '线下见面' && sceneCtx.indexOf(_locCtx) === -1) {
        sceneCtx = sceneCtx + '\n（这次见面的地点：' + _locCtx + '）';
    }
    var recentHistory = (this.dialogueTurns || []).filter(function(t) { return t.kind !== 'scene'; }).slice(-6).map(function(t) {
        return { role: t.sender === 'me' ? 'user' : 'assistant', content: t.text };
    });

var xpOn = (app.xpModeActive[this.tracesActiveCharId] === true);
    var memoryContext = app.getMemoryContext('traces_dialogue', role, { contextSummary: sceneCtx || this.tracesContextSummary, xpMode: xpOn });
    var systemPrompt = memoryContext + '\n\n这是一次面对面的对话，你可以用括号描写动作、神态、心理活动。请用中文回复，对话自然。';
    var msgs = [{ role: 'system', content: systemPrompt }].concat(recentHistory);

    // 先建一个空的 AI 气泡，流式往里填字
    var aiId = 'msg_' + (Date.now() + 1);
    var scroller = document.getElementById('chatScroller');
    var wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper ai';
    wrapper.id = aiId;

    // 头像
    var av = document.createElement('img');
    av.className = 'traces-avatar';
    var avatarUrl = '';
    if (role) {
        if (role.avatar && role.avatar.indexOf('img_')===0 && this.imageDB) avatarUrl = this.imageDB.get(role.avatar) || '';
        else if (role.avatar) avatarUrl = role.avatar;
    }
    if (avatarUrl) { av.src = avatarUrl; av.onerror=function(){av.style.display='none';}; }
    else {
        av.removeAttribute('src');
        av.style.background='linear-gradient(145deg,#c8d6e5,#a8b8cc)';
        av.style.display='flex'; av.style.alignItems='center'; av.style.justifyContent='center';
        av.style.color='#fff'; av.style.fontSize='14px'; av.style.fontWeight='600';
        var ph=document.createElement('span'); ph.innerText = role && role.name ? role.name.charAt(0) : '?';
        av.appendChild(ph);
    }
    wrapper.appendChild(av);

    var bubbleCol = document.createElement('div');
    bubbleCol.className = 'traces-bubble-col';
    var bubble = document.createElement('div');
    bubble.className = 'chat-bubble ai';
    bubble.innerHTML = '<span class="typing-cursor"></span>';
    bubbleCol.appendChild(bubble);
    wrapper.appendChild(bubbleCol);
    scroller.appendChild(wrapper);
    scroller.scrollTop = scroller.scrollHeight;

    var cfg = this.config;
    app.requestTextAPIStream(cfg, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model: cfg.model, messages: msgs })
    }, function(delta, full) {
        bubble.innerHTML = app.tracesParseInline(full) + '<span class="typing-cursor"></span>';
        scroller.scrollTop = scroller.scrollHeight;
    }).then(function(full) {
        bubble.innerHTML = app.tracesParseInline(full);
        wrapper.querySelector('.traces-msg-actions')?.remove();
        // 加操作按钮
        var actions = document.createElement('div');
        actions.className = 'traces-msg-actions';
        [['collect','star'],['edit','edit'],['regen','regen'],['del','trash']].forEach(function(a) {
            var b = document.createElement('button');
            b.className = 'traces-msg-act'; b.innerHTML = app._svgIcon(a[1]);
            b.onclick = function() { app.tracesMsgAction(a[0], 'ai', aiId); };
            actions.appendChild(b);
        });
        bubbleCol.appendChild(actions);
        if (!this.dialogueTurns) this.dialogueTurns = [];
        this.dialogueTurns.push({id: aiId, sender: 'ai', text: full, variants: [full], vi: 0});
        var rid = String(this.tracesActiveCharId);
        if (!this.tracesChats[rid]) this.tracesChats[rid] = [];
        this.tracesChats[rid].push({ id: aiId, ts: Date.now(), sender: 'ai', text: full, variants: [full], vi: 0 });
        this.saveAll();
        // 瞬息也累计状态评估（生活线，与 Pocket 共享同一份心情/浓度）
        if (this._ceStateTrackMsg && rid !== '1' && rid !== 1) {
            this._ceStateTrackMsg(rid);
            if (this._ceShouldEvaluateState(rid)) {
                var _tn = (this._ceName && this._ceName(rid)) || '角色';
                var _tctx = (this.tracesChats[rid] || []).slice(-30).map(function(m) {
                    if (m.sender === 'me' || m.sender === 'user') return '用户：' + (m.text || '');
                    if (m.sender === 'ai') return _tn + '：' + (m.text || '');
                    return '';
                }).filter(Boolean).join('\n');
                this._ceEvaluateState(rid, _tctx, 'traces');
            }
        }
    }.bind(this)).catch(function(e) {
        bubble.innerHTML = '（网络错误，请稍后再试）';
        console.warn(e);
    });
},

tracesGetAIReplySimple: async function(msgs, extraOptions = {}) {
    if (!this.config.key) {
        this.showModal('提示', '请先在设置中配置 API Key', '确定');
        return '（请先在设置中配置 API Key）';
    }
    try {
        var cfg = this.config;
        // 统一使用 OpenAI 兼容格式
        var res = await app.requestTextAPI(cfg, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + cfg.key
            },
            body: JSON.stringify({
                model: cfg.model,
                messages: msgs
            })
        });
        var data = await res.json();
        return data.choices[0].message.content || '';
    } catch(e) {
        console.warn(e);
        return '（网络错误，请稍后再试）';
    }
},

appendArticleBlock: function(type, text, id) {
    var scroller = document.getElementById('articleScroller');
    if (!scroller) return;
    var block = document.createElement('div');
    block.id = id;

    if (type === 'me') {
        block.className = 'article-guide-block';
        block.innerHTML = '<div class="article-block-title">我的引导诉求</div>' +
            '<div class="user-raw-text-box">' + this.tracesParseInline(text) + '</div>' +
            '<div class="traces-msg-actions">' +
                '<button class="traces-msg-act" title="重写" onclick="app._articleAction(\'edit\',\'' + escJs(id) + '\')">' + app._svgIcon('edit') + '</button>' +
                '<button class="traces-msg-act" title="删除" onclick="app._articleAction(\'del\',\'' + escJs(id) + '\')">' + app._svgIcon('trash') + '</button>' +
            '</div>';
    } else {
        block.className = 'article-output-block';
        block.innerHTML = '<div class="article-block-title">屿野落笔</div>' +
            '<div class="article-output-box">' + this.tracesParseInline(text) + '</div>' +
            '<div class="traces-msg-actions">' +
                '<button class="traces-msg-act" title="重写本段" onclick="app._articleAction(\'edit\',\'' + escJs(id) + '\')">' + app._svgIcon('edit') + '</button>' +
                '<button class="traces-msg-act" title="重说" onclick="app._articleAction(\'regen\',\'' + escJs(id) + '\')">'+ app._svgIcon('regen') + '</button>' +
                '<button class="traces-msg-act" title="分段重说（挑一段改）" onclick="app._articleAction(\'rewriteWhole\',\'' + escJs(id) + '\')">'+ app._svgIcon('pen') + '</button>' +
                '<button class="traces-msg-act" title="删除" onclick="app._articleAction(\'del\',\'' + escJs(id) + '\')">'+ app._svgIcon('trash') + '</button>' +
            '</div>';
    }
    scroller.appendChild(block);
    scroller.scrollTop = scroller.scrollHeight;

    if (!this.articleBlocks) this.articleBlocks = [];
    this.articleBlocks.push({id: id, type: type, text: text});
    this._saveArticleDraft();
},

// 文章块操作路由
_articleAction: function(fn, id) {
    this.currentEditorTargetId = id;
    this.currentEditorTargetType = this.articleBlocks.find(function(b){return b.id===id;}).type === 'me' ? 'me_article' : 'ai_article';
    if (fn === 'edit') this.editEditorNode();
    else if (fn === 'del') {
        var self = this;
        this.showModal('删除这段', '删除后无法恢复，确定吗？', '删除', function() {
            self.deleteEditorNode();
            self._saveArticleDraft();
        });
    } else if (fn === 'regen') this.regenerateEditorNode();
    else if (fn === 'rewriteWhole') this._rewriteParagraphPicker(id);
},

// 整段重写：把整个 AI 块重写（保留引导上下文）
// 分段重说：列出这个 block 的所有段落，用户选一段后让 AI 只改那段
_rewriteParagraphPicker: function(id) {
    var block = (this.articleBlocks || []).find(function(b){return b.id===id;});
    if (!block || !block.text) return;
    var paras = block.text.split('\n').filter(function(p){return p.trim();});
    if (paras.length <= 1) {
        // 只有一段，直接整段重说
        this._rewriteWholeArticleBlock(id);
        return;
    }
    // 用一个简单的 sheet 列出段落
    var titleEl = document.getElementById('menuTitle');
    var slot = document.getElementById('menuOptionsSlot');
    if (!slot) return;
    titleEl.innerText = '选择要重写的段落';
    slot.innerHTML = '';
    var self = this;
    paras.forEach(function(para, i) {
        var btn = document.createElement('button');
        btn.className = 'sheet-btn';
        btn.style.textAlign = 'left';
        btn.style.whiteSpace = 'normal';
        btn.style.lineHeight = '1.4';
        btn.innerText = (i+1) + '. ' + (para.length > 60 ? para.slice(0,60) + '…' : para);
        btn.onclick = function() {
            self.closeActionSheet();
            self.rewriteArticleParagraph(id, i);
        };
        slot.appendChild(btn);
    });
    document.getElementById('actionMenuMask').classList.add('show');
},

_rewriteWholeArticleBlock: function(id) {
    var block = this.articleBlocks.find(function(b){return b.id===id;});
    if (!block) return;
    var role = this.roles.find(function(r){return r.id===this.tracesActiveCharId;}.bind(this));
    if (!role) return;
    var memCtx = app.getMemoryContext('traces_article', role, {});
    var sys = memCtx + '\n\n请重写下面这段故事，保持与前文连贯、风格一致，写得更好。直接输出重写后的全文，不要解释。';
    app.showThinkingBubble();
    this.tracesGetAIReplySimple([{role:'system',content:sys},{role:'user',content:'原段落：\n'+block.text+'\n\n请重写。'}]).then(function(newText){
        app.removeThinkingBubble();
        if (!newText) return;
        block.text = newText.trim();
        var el = document.getElementById(id);
        if (el) { var box = el.querySelector('.article-output-box'); if (box) box.innerHTML = app.tracesParseInline(block.text); }
        // 同步 stream
        var node = this.tracesEditorStream.find(function(n){return n.content===block.text || n.variants[0]===block.text;});
        this._saveArticleDraft();
    }.bind(this));
},

sendArticleTurn: function() {
    var input = document.getElementById('articleInput');
    var val = input.value.trim();
    if (!val) return;

    // 1. 画用户引导 + 记录
    var myId = 'art_' + Date.now();
    this.appendArticleBlock('me', val, myId);
    this.tracesEditorStream.push({ type: 'user', content: val, variants: [val], activeVariant: 0 });

    input.value = '';
    input.style.height = '38px';

    // 2. 拼接历史记忆
    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return;
    var xpOn = (app.xpModeActive[this.tracesActiveCharId] === true);
    var memoryContext = app.getMemoryContext('traces_article', role, { contextSummary: this.tracesContextSummary, xpMode: xpOn });
    var systemPrompt = memoryContext + '\n\n这是长篇故事创作。请根据用户的引导诉求续写故事。用中文，风格优美自然，与前文连贯。';

    // 历史：保留近期原文，过长时压缩早期为摘要
    var allNodes = this.tracesEditorStream.slice();
    var history;
    if (allNodes.length <= 8) {
        history = allNodes.map(function(n) {
            return { role: n.type === 'user' ? 'user' : 'assistant', content: n.variants[n.activeVariant] };
        });
    } else {
        var early = allNodes.slice(0, allNodes.length - 6);
        var recent = allNodes.slice(allNodes.length - 6);
        var earlyText = early.map(function(n) { return (n.type === 'user' ? '用户引导：' : '故事：') + n.variants[n.activeVariant]; }).join('\n');
        history = [{ role: 'system', content: '【故事前情摘要（早期章节，已压缩）】\n' + earlyText }].concat(
            recent.map(function(n) { return { role: n.type === 'user' ? 'user' : 'assistant', content: n.variants[n.activeVariant] }; })
        );
    }

    var aiId = 'art_' + (Date.now() + 1);
    var artScroller = document.getElementById('articleScroller');
    var artBlock = document.createElement('div');
    artBlock.id = aiId;
    artBlock.className = 'article-output-block';
    artBlock.innerHTML = '<div class="article-block-title">屿野落笔</div><div class="article-output-box"><span class="typing-cursor"></span></div>';
    artScroller.appendChild(artBlock);
    artScroller.scrollTop = artScroller.scrollHeight;
    var artBox = artBlock.querySelector('.article-output-box');

    var cfg = this.config;
    app.requestTextAPIStream(cfg, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model: cfg.model, messages: [{role:'system',content:systemPrompt}].concat(history) })
    }, function(delta, full) {
        artBox.innerHTML = app.tracesParseInline(full) + '<span class="typing-cursor"></span>';
        artScroller.scrollTop = artScroller.scrollHeight;
    }).then(function(full) {
        app.removeThinkingBubble();
        artBox.innerHTML = app.tracesParseInline(full);
        // 加操作按钮
        var acts = document.createElement('div');
        acts.className = 'traces-msg-actions';
        [['edit','edit'],['regen','regen'],['rewriteWhole','pen'],['del','trash']].forEach(function(a){
            var b=document.createElement('button'); b.className='traces-msg-act'; b.innerHTML=app._svgIcon(a[1]);
            b.onclick=function(){ app._articleAction(a[0], aiId); };
            acts.appendChild(b);
        });
        artBlock.appendChild(acts);
        this.articleBlocks.push({id: aiId, type: 'ai', text: full});
        this.tracesEditorStream.push({ type: 'ai', content: full, variants: [full], activeVariant: 0 });
        this._saveArticleDraft();
    }.bind(this)).catch(function(e) {
        app.removeThinkingBubble();
        artBox.innerHTML = '（网络错误，请稍后再试）';
        console.warn(e);
    });
},

// 文章段落级重写：只重写选中的某一段（用户框选/指定某段后调用）
rewriteArticleParagraph: function(blockId, paraIndex) {
    var block = (this.articleBlocks || []).find(function(b) { return b.id === blockId; });
    if (!block) return;
    var paras = (block.text || '').split('\n');
    if (paraIndex < 0 || paraIndex >= paras.length) return;
    var oldPara = paras[paraIndex];
    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return;
    var memCtx = app.getMemoryContext('traces_article', role, {});
    var sys = memCtx + '\n\n这是故事创作中。请只重写下面这一段，保持与上下文连贯、风格一致，直接输出重写后的段落，不要解释。';
    var userMsg = '原段落：\n' + oldPara + '\n\n请重写这一段。';
    app.showThinkingBubble();
    this.tracesGetAIReplySimple([{role:'system',content:sys},{role:'user',content:userMsg}]).then(function(newPara) {
        app.removeThinkingBubble();
        if (!newPara) return;
        paras[paraIndex] = newPara.trim();
        block.text = paras.join('\n');
        // 更新 DOM
        var el = document.getElementById(blockId);
        if (el) {
            var box = el.querySelector('.article-output-box, .user-raw-text-box');
            if (box) box.innerHTML = app.tracesParseInline(block.text);
        }
        this._saveArticleDraft();
    }.bind(this));
},

// 把当前文章草稿存到 scriptData（退出前/自动）
_saveArticleDraft: function() {
    if (this.editorSource !== 'script' || !this.tracesActiveCharId) return;
    // 文章模式的草稿在 triggerFinalGeneration 时正式打包；这里暂存草稿以便刷新不丢
    if (!this.articleBlocks || !this.articleBlocks.length) return;
    var key = 'role_' + this.tracesActiveCharId;
    if (!app.scriptData[key]) app.scriptData[key] = { stories: [] };
    if (!Array.isArray(app.scriptData[key].stories)) app.scriptData[key].stories = [];
    // 找当前草稿（未命名草稿）
    var draftKey = 'draft_' + this.tracesActiveCharId;
    app.tracesDraftCache = app.tracesDraftCache || {};
    app.tracesDraftCache[draftKey] = { blocks: this.articleBlocks.slice(), stream: this.tracesEditorStream.slice(), ts: Date.now() };
    localStorage.setItem('pk_tracesDraftCache', JSON.stringify(app.tracesDraftCache));
},


openEditorMenu: function(type, id) {
    this.currentEditorTargetId = id;
    this.currentEditorTargetType = type;
    var titleEl = document.getElementById('menuTitle');
    var slot = document.getElementById('menuOptionsSlot');
    if (!slot) return;
    slot.innerHTML = '';
    
    if (type === 'me' || type === 'me_article') {
        titleEl.innerText = '调整我的内容';
        slot.innerHTML = '<button class="sheet-btn" onclick="app.editEditorNode()">改写</button>' +
            '<button class="sheet-btn" onclick="app.deleteEditorNode()">删除</button>';
    } else if (type === 'ai' || type === 'ai_article') {
        titleEl.innerText = '调整 AI 内容';
        slot.innerHTML = '<button class="sheet-btn" onclick="app.editEditorNode()">改写</button>' +
            '<button class="sheet-btn" onclick="app.regenerateEditorNode()">重说</button>' +
            '<button class="sheet-btn" onclick="app.deleteEditorNode()">删除</button>';
    }
    document.getElementById('actionMenuMask').classList.add('show');
},

editEditorNode: function() {
    this.closeActionSheet();
    var targetElem = document.getElementById(this.currentEditorTargetId);
    if (!targetElem) return;
    var textNode = targetElem.querySelector('.chat-bubble, .article-output-box, .user-raw-text-box');
    if (!textNode) return;
    var oldText = textNode.innerText;
    
    // 保存原始HTML
    var originalHtml = textNode.innerHTML;
    
    // 让文字变成可编辑状态
    textNode.contentEditable = "true";
    textNode.classList.add('editable-active-focus');
    textNode.focus();
    
    // 失去焦点时保存
    var saveHandler = function() {
        textNode.contentEditable = "false";
        textNode.classList.remove('editable-active-focus');
        var newText = textNode.innerText.trim();
        if (newText && newText !== oldText) {
            textNode.innerHTML = app.tracesParseInline(newText);
            // 更新存储
            if (app.currentEditorTargetType === 'me' || app.currentEditorTargetType === 'ai') {
                var turn = app.dialogueTurns.find(function(t) { return t.id === app.currentEditorTargetId; });
                if (turn) turn.text = newText;
                app._syncTracesChats();
            } else {
                var block = app.articleBlocks.find(function(b) { return b.id === app.currentEditorTargetId; });
                if (block) block.text = newText;
            }
        } else if (!newText) {
            // 如果删空了，恢复原内容
            textNode.innerHTML = originalHtml;
        }
        textNode.removeEventListener('blur', saveHandler);
    };
    
    textNode.addEventListener('blur', saveHandler);
    
    // 按 Enter 键时保存并取消编辑
    var keyHandler = function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            textNode.blur();
            textNode.removeEventListener('keydown', keyHandler);
        }
    };
    textNode.addEventListener('keydown', keyHandler);
},

deleteEditorNode: function() {
    this.closeActionSheet();
    var targetElem = document.getElementById(this.currentEditorTargetId);
    if (targetElem) targetElem.remove();
    if (this.currentEditorTargetType === 'me' || this.currentEditorTargetType === 'ai') {
        this.dialogueTurns = this.dialogueTurns.filter(function(t) { return t.id !== this.currentEditorTargetId; }.bind(this));
    } else {
        this.articleBlocks = this.articleBlocks.filter(function(b) { return b.id !== this.currentEditorTargetId; }.bind(this));
    }
},

regenerateEditorNode: function() {
    this.closeActionSheet();
    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return;
    
    var targetIndex = -1;
    if (this.currentEditorTargetType === 'ai') {
        targetIndex = this.dialogueTurns.findIndex(function(t) { return t.id === this.currentEditorTargetId; }.bind(this));
    } else if (this.currentEditorTargetType === 'ai_article') {
        targetIndex = this.articleBlocks.findIndex(function(b) { return b.id === this.currentEditorTargetId; }.bind(this));
    }
    if (targetIndex < 0) return;
    
    var isArticle = (this.currentEditorTargetType === 'ai_article');
    var mode = isArticle ? 'traces_article' : 'traces_dialogue';
    var memoryContext = app.getMemoryContext(mode, role, { contextSummary: this.tracesContextSummary });
    var systemPrompt = memoryContext + (isArticle
        ? '\n\n请根据用户的引导诉求，写一段完整的故事或文章。用中文，风格优美自然。直接输出文章内容。'
        : '\n\n这是一次面对面的对话，你可以用括号描写动作、神态、心理活动。请用中文回复，对话自然。');
    
    // 带完整上下文
    var msgs = [{ role: 'system', content: systemPrompt }];
    if (!isArticle) {
        for (var i = 0; i < targetIndex; i++) {
            var turn = this.dialogueTurns[i];
            msgs.push({ role: turn.sender === 'me' ? 'user' : 'assistant', content: turn.text });
        }
    } else {
        for (var j = 0; j < targetIndex; j++) {
            var block = this.articleBlocks[j];
            msgs.push({ role: block.type === 'me' ? 'user' : 'assistant', content: block.text });
        }
    }
    
    this.tracesGetAIReplySimple(msgs).then(function(newReply) {
        if (newReply) {
            if (this.currentEditorTargetType === 'ai') {
                var turn = this.dialogueTurns.find(function(t) { return t.id === this.currentEditorTargetId; }.bind(this));
                if (turn) {
                    // 重说：保留历史版本，追加新版本，切到最新；用户可左右切换
                    if (!Array.isArray(turn.variants)) turn.variants = [turn.text];
                    // 若当前不在最后一个版本，重说会在当前版本基础上另起新版本
                    turn.variants.push(newReply);
                    turn.vi = turn.variants.length - 1;
                    turn.text = newReply;
                    this._refreshBubble(turn);
                    this._syncTracesChats();
                }
            } else {
                var targetElem = document.getElementById(this.currentEditorTargetId);
                if (targetElem) {
                    var textNode = targetElem.querySelector('.chat-bubble, .article-output-box');
                    if (textNode) textNode.innerHTML = this.tracesParseInline(newReply);
                    var block = this.articleBlocks.find(function(b) { return b.id === this.currentEditorTargetId; }.bind(this));
                    if (block) block.text = newReply;
                }
            }
        }
    }.bind(this));
},

closeActionSheet: function() {
    document.getElementById('actionMenuMask').classList.remove('show');
},
closeStageOverlay: function() {
    var overlay = document.getElementById('stageOverlay');
    if (overlay) {
        overlay.classList.remove('stage-open');
    }
    this.temporaryPayload = null;
},
triggerFinalGeneration: function() {
    var structuredData = [];
    var mode = this.tracesEditorType;
    
    if (mode === 'chat') {
        if (!this.dialogueTurns || this.dialogueTurns.length === 0) {
            this.showModal('提示', '还没有任何对话内容', '确定');
            return;
        }
        structuredData = JSON.parse(JSON.stringify(this.dialogueTurns));
    } else {
        if (!this.articleBlocks || this.articleBlocks.length === 0) {
            this.showModal('提示', '还没有任何文章内容', '确定');
            return;
        }
        var aiBlocks = this.articleBlocks.filter(function(b) { return b.type === 'ai'; });
        aiBlocks.forEach(function(b) {
            structuredData.push({ text: b.text });
        });
    }
    
    var loader = document.getElementById('traces-article-writing-loader');
    if (loader) loader.classList.add('show');
    
    // 生成标题和摘要
    this._generateFinalTitleAndSummary(structuredData, mode).then(function(result) {
        if (loader) loader.classList.remove('show');
        document.getElementById('cardTitle').innerText = result.title;
        document.getElementById('cardSummary').value = result.summary;
        this.temporaryPayload = {
            title: result.title,
            summary: result.summary,
            mode: mode,
            rawData: structuredData
        };
        document.getElementById('stageOverlay').classList.add('stage-open');
    }.bind(this)).catch(function() {
        if (loader) loader.classList.remove('show');
        document.getElementById('cardTitle').innerText = mode === 'chat' ? '对话记录' : '文章片段';
        document.getElementById('cardSummary').value = '一段美好的回忆';
        this.temporaryPayload = {
            title: mode === 'chat' ? '对话记录' : '文章片段',
            summary: '一段美好的回忆',
            mode: mode,
            rawData: structuredData
        };
        document.getElementById('stageOverlay').classList.add('stage-open');
    }.bind(this));
},

_generateFinalTitleAndSummary: async function(structuredData, mode) {
    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return { title: mode === 'chat' ? '对话记录' : '文章片段', summary: '一段美好的回忆' };
    
    var contentText = '';
    if (mode === 'chat') {
        for (var i = 0; i < structuredData.length; i++) {
            var turn = structuredData[i];
            var speaker = turn.sender === 'me' ? (this.user.homeName || '用户') : app._ceName(role);
            contentText += speaker + '：' + turn.text + '\n';
        }
    } else {
        for (var j = 0; j < structuredData.length; j++) {
            contentText += structuredData[j].text + '\n\n';
        }
    }
    
    if (contentText.length === 0) {
        return { title: mode === 'chat' ? '对话记录' : '文章片段', summary: '一段美好的回忆' };
    }
    
    var prompt = '根据以下内容，生成一个简短的标题（10字以内）和一段给AI看的摘要（40字以内）。摘要不是给用户看的故事简介，而是"以后聊天必须记住的信息"。忽略环境描写、心理活动、重复对话，只保留：1.发生了什么重要事件 2.关系有没有变化 3.有没有新的共同约定 4.有没有以后会提到的共同记忆。输出格式：标题：xxx；摘要：xxx';
    if (this.tracesContextSummary && this.tracesContextSummary.length > 0) {
        prompt = '【前置剧情】' + this.tracesContextSummary + '\n' + prompt;
    }
    
    var title = '';
    var summary = '';
    
    if (this.config.key) {
        try {
            var cfg = this.config;
            var response;
            if (cfg.provider === 'deepseek') {
                var res = await app.requestTextAPI(cfg, {
                    method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
                    body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: '你是总结助手。' }, { role: 'user', content: prompt + '\n' + contentText }] })
                });
                var data = await res.json();
                response = data.choices[0].message.content;
            } else if (cfg.proxy) {
                var res2 = await fetch(cfg.proxy, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: cfg.url + '/chat/completions', model: cfg.model, messages: [{ role: 'system', content: '你是总结助手。' }, { role: 'user', content: prompt + '\n' + contentText }], key: cfg.key })
                });
                var data2 = await res2.json();
                response = data2.choices[0].message.content;
            }
            if (response) {
                var titleMatch = response.match(/标题[：:]\s*(.+?)(?=摘要|$)/);
                var summaryMatch = response.match(/摘要[：:]\s*(.+?)$/);
                if (titleMatch) title = titleMatch[1].trim().substring(0, 10);
                if (summaryMatch) summary = summaryMatch[1].trim().substring(0, 40);
            }
        } catch(e) {
            console.warn(e);
        }
    }
    
    if (!title) title = mode === 'chat' ? '对话记录' : '文章片段';
    if (!summary) summary = '一段美好的回忆';
    
    return { title: title, summary: summary };
},

commitCardFlyAway: function() {
    if (!this.temporaryPayload) return;
    
    var finalTitle = document.getElementById('cardTitle').innerText.trim();
    var finalSummaryEl = document.getElementById('cardSummary');
    var finalSummary = finalSummaryEl.innerText.trim();
    
    if (!finalTitle) finalTitle = '未命名';
    if (!finalSummary) finalSummary = '无摘要';
    
    var roleId = this.tracesActiveCharId;
    if (!roleId) return;
    
    // 读三态选择
    var memoryType = 'short';
    var radios = document.querySelectorAll('input[name="cardMemoryType"]');
    for (var ri = 0; ri < radios.length; ri++) {
        if (radios[ri].checked) { memoryType = radios[ri].value; break; }
    }
    // 兼容：长期也同步到 syncPocket 旧字段（保持老逻辑可用）
    var syncPocketValue = (memoryType === 'long');
    
    var cardId = 'card_' + Date.now();
    var newCard = {
        id: cardId,
        title: finalTitle,
        summary: finalSummary,
        type: this.temporaryPayload.mode,
        nodes: this.temporaryPayload.rawData,
        timestamp: Date.now(),
        syncPocket: syncPocketValue,
        memoryType: memoryType
    };
    
    var charData = this.tracesGetCharData(roleId);
    charData.cards.unshift(newCard);
    this.saveAll();
    
    // 飞出动画
    var flyCard = document.getElementById('flyCard');
    if (flyCard) {
        flyCard.classList.add('fly-away-anim');
    }
    
    var stageOverlay = document.getElementById('stageOverlay');
    
    setTimeout(function() {
        if (stageOverlay) {
            stageOverlay.classList.remove('stage-open');
        }
        if (flyCard) {
            flyCard.classList.remove('fly-away-anim');
        }
        this.tracesExitEditor();
        this.tracesRenderAlbum();
        this.temporaryPayload = null;
    }.bind(this), 600);
},
    tracesParseInline(text) { return app.richText(text); },
   tracesAppendChatBubble: function(stage, nodeData, index) {
    var div = document.createElement('div');
    div.className = nodeData.type === 'user' ? 'msg-wrapper me' : 'msg-wrapper ai';
    div.setAttribute('data-node-id', nodeData.id);
    div.setAttribute('data-node-index', index);
    var bubble = document.createElement('div');
    bubble.className = 'chat-bubble ' + (nodeData.type === 'user' ? 'me' : 'ai');
    bubble.innerHTML = app.tracesParseInline(nodeData.content);
    var moreTrigger = document.createElement('div');
    moreTrigger.className = 'msg-more-trigger';
    moreTrigger.innerText = '…';
    moreTrigger.onclick = (function(idx) { return function() { app.tracesOpenActionMenu(idx); }; })(index);
    div.appendChild(bubble);
    div.appendChild(moreTrigger);
    stage.appendChild(div);
    return div;
},

    tracesOpenActionMenu: function(index, el) {
    app.tracesTargetedNodeIndex = index;
    app.tracesTargetedDOM = el;
    var node = app.tracesEditorStream[index];
    if (!node) return;
    var slot = document.getElementById('menuOptionsSlot');
    var titleEl = document.getElementById('menuTitle');
    if (node.type === 'user') {
        titleEl.innerText = '调整我的内容';
        slot.innerHTML = '<button class="sheet-btn" onclick="app.tracesEditNode()">改写</button><button class="sheet-btn" onclick="app.tracesDeleteNode()">删除</button>';
    } else {
        titleEl.innerText = '调整 AI 内容';
        slot.innerHTML = '<button class="sheet-btn" onclick="app.tracesEditNode()">改写</button><button class="sheet-btn" onclick="app.tracesRegenerateNode()">重说</button><button class="sheet-btn" onclick="app.tracesDeleteNode()">删除</button>';
    }
    document.getElementById('actionMenuMask').classList.add('show');
},

tracesCloseActionSheet: function() { document.getElementById('actionMenuMask').classList.remove('show'); },

tracesEditNode: function() {
    app.tracesCloseActionSheet();
    var node = app.tracesEditorStream[app.tracesTargetedNodeIndex];
    if (!node) return;
    var oldText = node.content;
    var inputArea = document.createElement('textarea');
    inputArea.value = oldText;
    inputArea.style.cssText = 'width:100%;height:120px;background:var(--bg-card);border:none;border-radius:12px;padding:12px;font-size:14px;color:var(--text-main);outline:none;resize:none;';
    var mask = document.getElementById('p-modal-mask');
    document.getElementById('p-modal-title').innerText = '编辑内容';
    document.getElementById('p-modal-body').innerHTML = '';
    document.getElementById('p-modal-body').appendChild(inputArea);
    var btn = document.getElementById('p-btn-confirm');
    btn.innerText = '保存';
    btn.style.display = 'block';
    btn.onclick = function() {
        var newText = inputArea.value.trim();
        if (newText) {
            node.content = newText;
            app.saveAll();
            var stage = $('traces-editor-stage');
            stage.innerHTML = '';
            for (var i = 0; i < app.tracesEditorStream.length; i++) {
                var n = app.tracesEditorStream[i];
                if (app.tracesEditorType === 'chat') {
                    app.tracesAppendChatBubble(stage, n, i);
                } else {
                    var isMe = (n.type === 'user');
                    app.tracesAppendArticleBlock(stage, n, i, isMe);
                }
            }
        }
        app.closeModal(mask);
    };
    document.getElementById('p-btn-cancel').style.display = 'block';
    app.openModal(mask);
},

tracesDeleteNode: function() {
    app.tracesCloseActionSheet();
    if (app.tracesTargetedNodeIndex !== null && app.tracesTargetedNodeIndex < app.tracesEditorStream.length) {
        app.tracesEditorStream.splice(app.tracesTargetedNodeIndex, 1);
        var stage = $('traces-editor-stage');
        stage.innerHTML = '';
        for (var i = 0; i < app.tracesEditorStream.length; i++) {
            var n = app.tracesEditorStream[i];
            if (app.tracesEditorType === 'chat') {
                app.tracesAppendChatBubble(stage, n, i);
            } else {
                var isMe = (n.type === 'user');
                app.tracesAppendArticleBlock(stage, n, i, isMe);
            }
        }
    }
},

tracesRegenerateNode: function() {
    app.tracesCloseActionSheet();
    var role = app.roles.find(function(r) { return r.id === app.tracesActiveCharId; });
    if (!role) return;
    var node = app.tracesEditorStream[app.tracesTargetedNodeIndex];
    if (!node) return;
    var oldUserText = '';
    for (var i = app.tracesTargetedNodeIndex - 1; i >= 0; i--) {
        if (app.tracesEditorStream[i].type === 'user') {
            oldUserText = app.tracesEditorStream[i].content;
            break;
        }
    }
    if (oldUserText) {
        var _sysPrompt = '这是一次面对面的对话，你可以用括号描写动作、神态、心理活动。请用中文回复，对话自然。';
        var _msgs = [{ role: 'system', content: _sysPrompt }, { role: 'user', content: oldUserText }];
        app.tracesGetAIReplySimple(_msgs).then(function(newReply) {
            if (newReply) {
                node.content = newReply;
                var stage = $('traces-editor-stage');
                stage.innerHTML = '';
                for (var j = 0; j < app.tracesEditorStream.length; j++) {
                    var n = app.tracesEditorStream[j];
                    if (app.tracesEditorType === 'chat') {
                        app.tracesAppendChatBubble(stage, n, j);
                    } else {
                        var isMe = (n.type === 'user');
                        app.tracesAppendArticleBlock(stage, n, j, isMe);
                    }
                }
            }
        });
    }
},

tracesOpenPreview: function() {
    if (this.tracesEditorStream.length === 0) {
        this.showModal('提示', '还没有任何内容', '确定');
        return;
    }
    // 显示 loading
    var loader = document.getElementById('traces-article-writing-loader');
    if (loader) loader.classList.add('show');
    
    // 调用 AI 生成标题和摘要
    this._generateTitleAndSummary().then(function(result) {
        if (loader) loader.classList.remove('show');
        document.getElementById('traces-preview-title').value = result.title;
        document.getElementById('traces-preview-summary').value = result.summary;
        document.getElementById('pop-preview-overlay').style.display = 'flex';
    }.bind(this)).catch(function() {
        if (loader) loader.classList.remove('show');
        document.getElementById('traces-preview-title').value = this.tracesEditorType === 'chat' ? '对话记录' : '文章片段';
        document.getElementById('traces-preview-summary').value = '一段美好的回忆';
        document.getElementById('pop-preview-overlay').style.display = 'flex';
    }.bind(this));
},

_generateTitleAndSummary: async function() {
    var role = this.roles.find(function(r) { return r.id === this.tracesActiveCharId; }.bind(this));
    if (!role) return { title: '未命名', summary: '无摘要' };
    
    // 收集所有对话/文章内容
    var contentText = '';
    for (var i = 0; i < this.tracesEditorStream.length; i++) {
        var n = this.tracesEditorStream[i];
        var speaker = n.type === 'user' ? (this.user.homeName || '用户') : app._ceName(role);
        contentText += speaker + '：' + n.content + '\n';
    }
    
    if (contentText.length === 0) {
        return { title: this.tracesEditorType === 'chat' ? '对话记录' : '文章片段', summary: '一段美好的回忆' };
    }
    
    var prompt = '根据以下内容，生成一个简短的标题（10字以内）和一段核心主旨（40字以内）。输出格式：标题：xxx；主旨：xxx';
    if (this.tracesContextSummary && this.tracesContextSummary.length > 0) {
        prompt = '【前置剧情】' + this.tracesContextSummary + '\n' + prompt;
    }
    
    var title = '';
    var summary = '';
    
    if (this.config.key) {
        try {
            var cfg = this.config;
            var response;
            if (cfg.provider === 'deepseek') {
                var res = await app.requestTextAPI(cfg, {
                    method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
                    body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: '你是总结助手。' }, { role: 'user', content: prompt + '\n' + contentText }] })
                });
                var data = await res.json();
                response = data.choices[0].message.content;
            } else if (cfg.proxy) {
                var res2 = await fetch(cfg.proxy, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: cfg.url + '/chat/completions', model: cfg.model, messages: [{ role: 'system', content: '你是总结助手。' }, { role: 'user', content: prompt + '\n' + contentText }], key: cfg.key })
                });
                var data2 = await res2.json();
                response = data2.choices[0].message.content;
            }
            if (response) {
                var titleMatch = response.match(/标题[：:]\s*(.+?)(?=主旨|$)/);
                var summaryMatch = response.match(/主旨[：:]\s*(.+?)$/);
                if (titleMatch) title = titleMatch[1].trim().substring(0, 10);
                if (summaryMatch) summary = summaryMatch[1].trim().substring(0, 40);
            }
        } catch(e) {
            console.warn(e);
        }
    }
    
    if (!title) title = this.tracesEditorType === 'chat' ? '对话记录' : '文章片段';
    if (!summary) summary = '一段美好的回忆';
    
    return { title: title, summary: summary };
},

tracesSaveSelectedMessages: function() {
    var roleId = this.activeRoleId;
    var role = (this.roles || []).find(function(r) { return String(r.id) === String(roleId); });
    var ids = (this.selectedMessageIds || []).slice();
    if (!role || !ids.length) { if (this._capsule) this._capsule('先选择几条聊天消息','info'); return; }
    var messages = (this.chats && this.chats[roleId]) || [];
    var selected = messages.filter(function(m) { return ids.indexOf(m.ts) !== -1; });
    if (!selected.length) { if (this._capsule) this._capsule('没有找到选中的消息，请重新选择','warn'); return; }
    var stream = [];
    selected.forEach(function(m) {
        var c = m && m.content;
        var text = '';
        if (typeof c === 'string') text = c;
        else if (c && typeof c.text === 'string') text = c.text;
        else if (m && typeof m.text === 'string') text = m.text;
        else if (m && m.msgType === 'call_record') text = '[通话记录]';
        else if (m && m.msgType === 'image') text = '[图片消息]';
        else if (m && m.msgType === 'voice') text = '[语音消息]';
        text = String(text || '').trim();
        if (!text) return;
        var mine = m.sender === 'user' || m.role === 'user' || m.from === 'user';
        stream.push({ type: mine ? 'user' : 'ai', content: text, variants: [text], activeVariant: 0 });
    });
    if (!stream.length) { if (this._capsule) this._capsule('选中的消息没有可保存的文字内容','warn'); return; }
    this.tracesActiveCharId = roleId;
    this.tracesEditorType = 'chat';
    this.tracesEditorStream = stream;
    var date = new Date();
    var title = (this._ceName ? this._ceName(role) : role.name || '角色') + ' · ' + (date.getMonth()+1) + '月' + date.getDate() + '日 · 聊天片段';
    var summary = stream.slice(0, 5).map(function(n) { return (n.type === 'user' ? ((app.user && (app.user.homeName || app.user.name)) || '我') : ((app._ceName && app._ceName(role)) || role.name || 'TA')) + '：' + n.content.slice(0, 65); }).join('\n');
    var titleEl = document.getElementById('traces-preview-title');
    var summaryEl = document.getElementById('traces-preview-summary');
    if (titleEl) titleEl.value = title;
    if (summaryEl) summaryEl.value = summary;
    var overlay = document.getElementById('pop-preview-overlay');
    if (overlay) overlay.style.display = 'flex';
},

tracesClosePreview: function() { $('pop-preview-overlay').style.display = 'none'; },

tracesSaveAndAnimate: function() {
    var title = document.getElementById('traces-preview-title').value.trim();
    var summary = document.getElementById('traces-preview-summary').value.trim();
    if (!title) title = '未命名';
    if (!summary) summary = '无摘要';
    var roleId = app.tracesActiveCharId;
    if (!roleId) return;
    var cardId = 'card_' + Date.now();
    var syncPocketCheckbox = document.getElementById('cardSyncPocket');
    var syncPocketValue = syncPocketCheckbox ? syncPocketCheckbox.checked : false;
    var newCard = {
        id: cardId,
        title: title,
        summary: summary,
        type: app.tracesEditorType,
        nodes: app.tracesEditorStream.slice(),
        timestamp: Date.now(),
        syncPocket: syncPocketValue,
        source: app.editorSource || 'traces'
    };
    if (app.editorSource === 'script') {
        // 剧本故事：存到 scriptData
        var scriptChar = app.scriptGetCharData(roleId);
        scriptChar.stories.unshift(newCard);
        app.saveAll();
        app.tracesClosePreview();
        app.tracesExitEditor();
        app.scriptRenderAlbum();
    } else {
        // 瞬息对话：存到 tracesData
        var charData = app.tracesGetCharData(roleId);
        charData.cards.unshift(newCard);
        app.saveAll();
        // 瞬息故事影响心情：只有syncPocket=true的故事才触发状态评估
        if (syncPocketValue && roleId && String(roleId) !== '1') {
            var storyText = title + '\n' + summary + '\n' + app.tracesEditorStream.map(function(n) { return (n.role || '') + '：' + (n.text || ''); }).join('\n');
            app._ceEvaluateState(roleId, storyText);
        }
        app.tracesClosePreview();
        app.tracesExitEditor();
        app.tracesRenderAlbum();
    }
    var animLayer = $('traces-anim-layer');
    if (animLayer) {
        document.getElementById('traces-anim-title').innerText = title;
        document.getElementById('traces-anim-summary').innerText = summary;
        animLayer.style.display = 'flex';
        setTimeout(function() {
            animLayer.style.display = 'none';
        }, 1600);
    }
    // 如果是结束会面，清除进行中状态
    if (app._endingMeeting) {
        delete app.activeMeetings[String(roleId)];
        app._endingMeeting = false;
        app.saveAll();
    }
},

    tracesExitEditor: function() {
        // 消息已实时存入 tracesChats，退出直接返回，不打包、不清空
        app.saveAll();
        document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
        if (app.editorSource === 'script') {
            $('script-view').classList.add('active');
            app.currentView = 'script';
            app.scriptRenderAlbum();
        } else {
            $('traces-view').classList.add('active');
            app.currentView = 'traces';
            app.tracesRenderCharRow();
        }
        app.tracesEditorStream = [];
    },

    // 结束会面：打包成卡片存档，并清除进行中状态
    tracesEndMeeting: function() {
        if (app.tracesEditorType === 'chat' && app.tracesActiveCharId) {
            var rid = String(app.tracesActiveCharId);
            // 如果有内容，走打包流程
            if ((app.tracesEditorStream || []).length > 0) {
                // 直接触发预览弹窗让用户填标题
                app.tracesOpenPreview();
                // 预览确认后，tracesSaveAndAnimate 会打包并存 tracesData，
                // 这里额外标记结束时清除 activeMeeting
                app._endingMeeting = true;
                return;
            }
            // 没内容直接清除
            delete app.activeMeetings[rid];
            app.saveAll();
        }
        app.tracesExitEditor();
    },

tracesOpenReview: function(cardId) {
    var roleId = app.tracesActiveCharId || app.scriptActiveCharId;
    if (!roleId) return;
    var charData = app.tracesGetCharData(roleId);
    var card = null;
    var cardIndex = -1;
    for (var i = 0; i < charData.cards.length; i++) {
        if (charData.cards[i].id === cardId) {
            card = charData.cards[i];
            cardIndex = i;
            break;
        }
    }
    // 如果瞬息里没有，去剧本里找
    if (!card) {
        var scriptData = app.scriptGetCharData(roleId);
        for (var j = 0; j < (scriptData.stories || []).length; j++) {
            if (scriptData.stories[j].id === cardId) { card = scriptData.stories[j]; break; }
        }
    }
    if (!card) return;
    var stage = document.getElementById('traces-review-stage');
    if (!stage) return;
    stage.innerHTML = '';
    
    // 添加标题
    var titleDiv = document.createElement('div');
    titleDiv.style.cssText = 'font-family:var(--font-serif); font-size:20px; font-weight:600; color:var(--text-main); padding:4px; margin-bottom:12px;';
    titleDiv.innerText = card.title;
    stage.appendChild(titleDiv);
    
    // 添加摘要
    var summaryDiv = document.createElement('div');
    summaryDiv.style.cssText = 'font-family:var(--font-serif); font-size:13px; color:var(--text-sub); line-height:1.6; padding:14px; background:rgba(255,255,255,0.5); border:1px solid var(--border-light); border-radius:16px; margin-bottom:12px;';
    summaryDiv.innerHTML = app.tracesParseInline(card.summary);
    stage.appendChild(summaryDiv);
    
    // 添加 syncPocket 开关行
    var switchRow = document.createElement('div');
    switchRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; padding:10px 4px; margin-bottom:16px; border-bottom:1px solid var(--border-light);';
    var switchLabel = document.createElement('span');
    switchLabel.style.cssText = 'font-size:13px; color:var(--text-main);';
    switchLabel.innerText = '写入Pocket共同经历';
    var switchContainer = document.createElement('button');
    switchContainer.type = 'button';
    switchContainer.className = 'ui-switch' + (card.syncPocket ? ' is-on' : '');
    switchContainer.setAttribute('role', 'switch');
    switchContainer.setAttribute('aria-checked', card.syncPocket ? 'true' : 'false');
    switchContainer.setAttribute('aria-label', '写入Pocket共同经历');
    var switchTrack = document.createElement('span');
    switchTrack.id = 'review-sync-track';
    switchTrack.className = 'ui-switch-track';
    var switchThumb = document.createElement('span');
    switchThumb.id = 'review-sync-thumb';
    switchThumb.className = 'ui-switch-thumb';
    switchContainer.appendChild(switchTrack);
    switchContainer.appendChild(switchThumb);
    switchContainer.onclick = function(e) {
        e.stopPropagation();
        var newVal = !card.syncPocket;
        card.syncPocket = newVal;
        // 更新数据
        var data = app.tracesGetCharData(roleId);
        if (data.cards[cardIndex]) {
            data.cards[cardIndex].syncPocket = newVal;
        }
        app.saveAll();
        // 更新UI
        app._setSwitchState(switchContainer, newVal);
        // 刷新专辑
        app.tracesRenderAlbum();
        // 提示
        app.showModal('已更新', newVal ? '已开启Pocket共同经历' : '已关闭Pocket共同经历', '确定');
    };
    switchRow.appendChild(switchLabel);
    switchRow.appendChild(switchContainer);
    stage.appendChild(switchRow);
    
    // 添加内容
    if (card.type === 'chat') {
        var scrollerBox = document.createElement('div');
        scrollerBox.style.cssText = 'display:flex; flex-direction:column; gap:16px;';
        for (var j = 0; j < card.nodes.length; j++) {
            var node = card.nodes[j];
            // 修复：使用 node.sender 而不是 node.type
            var isUser = (node.sender === 'me');
            var bubble = document.createElement('div');
            bubble.style.cssText = isUser ? 
                'align-self:flex-end; background:var(--bubble-me); color:var(--text-main); border-bottom-right-radius:4px; padding:14px 18px; border-radius:16px; font-family:var(--font-serif); font-size:14.5px; line-height:1.6; max-width:80%;' :
                'align-self:flex-start; background:var(--bubble-char); color:var(--text-main); border-top-left-radius:4px; padding:14px 18px; border-radius:16px; font-family:var(--font-serif); font-size:14.5px; line-height:1.6; max-width:80%;';
            bubble.innerHTML = app.tracesParseInline(node.text || node.content || '');
            scrollerBox.appendChild(bubble);
        }
        stage.appendChild(scrollerBox);
    } else {
        var textContainer = document.createElement('div');
        textContainer.style.cssText = 'font-family:var(--font-serif); font-size:15px; color:var(--text-main); line-height:1.8; white-space:pre-wrap;';
        var combinedText = '';
        for (var k = 0; k < card.nodes.length; k++) {
            // 文章模式下，取 ai 类型的内容，或者直接取 text
            if (card.nodes[k].type === 'ai' || card.nodes[k].sender === 'ai') {
                combinedText += (card.nodes[k].text || card.nodes[k].content || '') + '\n\n';
            } else if (typeof card.nodes[k] === 'object' && card.nodes[k].text) {
                combinedText += card.nodes[k].text + '\n\n';
            }
        }
        if (!combinedText) {
            combinedText = '暂无内容';
        }
        textContainer.innerHTML = app.tracesParseInline(combinedText);
        stage.appendChild(textContainer);
    }
    
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    document.getElementById('traces-review-view').classList.add('active');
    app.currentView = 'traces-review';
},

tracesExitReview: function() {
    document.querySelectorAll('.view-panel').forEach(function(v) { v.classList.remove('active'); });
    $('traces-view').classList.add('active');
    app.currentView = 'traces';
},

tracesDeleteCard: function(cardId) {
    var that = this;
    app.showModal('确认删除', '确定删除这张卡片吗？', '确定删除', function() {
        var roleId = that.tracesActiveCharId;
        if (!roleId) return;
        var charData = that.tracesGetCharData(roleId);
        for (var i = 0; i < charData.cards.length; i++) {
            if (charData.cards[i].id === cardId) {
                charData.cards.splice(i, 1);
                break;
            }
        }
        that.saveAll();
        // 保存当前滚动位置
        var container = document.getElementById('traces-album-container');
        var oldScrollLeft = container ? container.scrollLeft : 0;
        that.tracesRenderAlbum();
        // 恢复滚动位置
        if (container && !that.tracesViewMode === 'grid') {
            setTimeout(function() { container.scrollLeft = oldScrollLeft; }, 50);
        }
    });
},


renderWorldbookListWithToggle() {
    var container = document.getElementById('worldbook-list');
    if (!container) return;
    var defaultWorldbookId = localStorage.getItem('pk_defaultWorldbookId') || 'wb_default';
    var defaultWb = app.worldbooks.find(function(w) { return w.id === defaultWorldbookId; });
    var activeNameEl = document.getElementById('active-worldbook-name');
    if (activeNameEl) activeNameEl.innerText = defaultWb ? '● ' + defaultWb.name : '● 默认世界观';
    if (!app.worldbooks || app.worldbooks.length === 0) {
        container.innerHTML = '<div style="text-align:center;color:var(--text-sub);padding:40px;">暂无世界书，点 + 添加</div>';
        return;
    }
    container.innerHTML = app.worldbooks.map(function(wb) {
        var isActive = (wb.id === defaultWorldbookId);
        var isDefault = (wb.id === 'wb_default');
        var trashBtn = isDefault ? '' :
            '<button type="button" onclick="event.stopPropagation();app.deleteWorldbook(\'' + escJs(wb.id) + '\')" title="删除世界书" style="flex-shrink:0;width:34px;height:34px;margin-left:6px;display:flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--text-light);cursor:pointer;-webkit-tap-highlight-color:transparent;"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg></button>';
        return '<div class="chat-item" style="border-bottom:1px solid var(--border-light);">' +
            '<div style="flex:1;min-width:0;cursor:pointer;" onclick="app.openWorldbookEditor(\'' + escJs(wb.id) + '\')">' +
                '<div style="font-size:15px;color:var(--text-main);font-weight:500;">' + esc(wb.name) + (isDefault ? ' <span style="font-size:11px;color:var(--text-light);font-weight:400;">（内置，不可删）</span>' : '') + '</div>' +
                '<div style="font-size:12px;color:var(--text-sub);margin-top:4px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;">' + esc(wb.desc || '无描述') + '</div>' +
            '</div>' +
            trashBtn +
            '<button type="button" class="ui-switch' + (isActive ? ' is-on' : '') + '" role="switch" aria-checked="' + isActive + '" aria-label="设为默认世界书" style="margin-left:8px;" onclick="event.stopPropagation();app.setDefaultWorldbook(\'' + escJs(wb.id) + '\',this)">' +
                '<span class="ui-switch-track"></span>' +
                '<span class="ui-switch-thumb"></span>' +
            '</button>' +
        '</div>';
    }).join('');
},

setDefaultWorldbook(id, control) {
    localStorage.setItem('pk_defaultWorldbookId', id);
    if (control) app._syncExclusiveSwitches(control, control);
    else app.renderWorldbookListWithToggle();
},

openWorldbookEditor(id) {
    var wb = id ? app.worldbooks.find(function(w) { return w.id === id; }) : null;
    var isNew = !wb;
    var isDefault = !!(wb && wb.id === 'wb_default');
    var namePh = '填写世界书名称';
    var descPh = '只写这个世界“稳定的背景设定”，不写具体剧情或角色经历。\n建议分行写：\n· 时代 / 地点：什么年代、什么城市或架空世界\n· 社会规则：制度、阶层、禁忌、习俗\n· 科技 / 异能水平：有无魔法、系统、特殊能力\n· 日常设定：货币、通讯、交通、常用场景\n· 与现实不同的地方：需要 AI 始终遵守的世界规则\n\n这里没写的，一律按现实世界处理。';
    var nameInput = '<input id="wb-name" placeholder="' + esc(namePh) + '" style="width:100%;margin-bottom:12px;padding:12px;background:var(--bg-card);border:none;border-radius:12px;color:var(--text-main);" value="' + esc((wb ? wb.name : '')) + '"' + (isDefault ? ' disabled' : '') + '>';
    var descArea = '<textarea id="wb-desc" placeholder="' + esc(descPh) + '" style="width:100%;height:180px;padding:12px;background:var(--bg-card);border:none;border-radius:12px;color:var(--text-main);resize:none;white-space:pre-wrap;line-height:1.7;"' + (isDefault ? ' disabled' : '') + '>' + esc((wb ? (wb.desc || '') : '')) + '</textarea>';
    var html = isDefault ? '<div style="text-align:center;padding:20px;color:var(--text-sub);">默认世界观不可编辑或删除</div>' : nameInput + descArea;
    // 非默认、已存在的世界书，弹窗里再给一个删除入口
    if (!isNew && !isDefault) {
        html += '<div style="text-align:center;margin-top:14px;"><button type="button" onclick="app.deleteWorldbookFromEditor(\'' + escJs(wb.id) + '\')" style="border:0;background:transparent;color:#d06666;font-size:13px;cursor:pointer;padding:6px 10px;">删除此世界书</button></div>';
    }
    var mask = document.getElementById('p-modal-mask');
    document.getElementById('p-modal-title').innerText = isNew ? '新建世界书' : '编辑世界书';
    document.getElementById('p-modal-body').innerHTML = html;
    document.getElementById('p-modal-body').style.whiteSpace = 'normal';
    document.getElementById('p-btn-cancel').style.display = 'block';
    var btn = document.getElementById('p-btn-confirm');
    btn.innerText = '保存'; btn.style.display = isDefault ? 'none' : 'block';
    if (!isDefault) {
        btn.onclick = function() {
            var nameEl = document.getElementById('wb-name');
            var descEl = document.getElementById('wb-desc');
            if (!nameEl) { app.closeModal(mask); return; }
            var name = nameEl.value.trim();
            var desc = descEl.value.trim();
            if (!name) { app.showModal('提示', '请输入世界书名称', '知道啦'); return; }
            if (isNew) {
                app.worldbooks.push({ id: 'wb_' + Date.now(), name: name, desc: desc });
            } else if (wb) {
                wb.name = name;
                wb.desc = desc;
            }
            app.saveAll();
            app.closeModal(mask);
            app.renderWorldbookListWithToggle();
        };
    }
    app.openModal(mask);
},

// 编辑弹窗里删除：先关掉编辑弹窗，再走确认删除
deleteWorldbookFromEditor: function(id) {
    var mask = document.getElementById('p-modal-mask');
    if (mask) app.closeModal(mask);
    app.deleteWorldbook(id);
},

deleteWorldbook(id) {
    if (id === 'wb_default') return;
    app.showModal('确认删除', '删除后，使用该世界书的角色将恢复默认世界观', '确定删除', function() {
        app.worldbooks = app.worldbooks.filter(function(w) { return w.id !== id; });
        var defaultId = localStorage.getItem('pk_defaultWorldbookId');
        if (defaultId === id) {
            localStorage.setItem('pk_defaultWorldbookId', 'wb_default');
        }
        app.roles.forEach(function(r) {
            if (r.activeWorldbook === id) r.activeWorldbook = 'wb_default';
        });
        // 同步重置 Character Engine 角色里的世界观引用，避免留下悬空 id
        try {
            app.roles.forEach(function(r) {
                var ch = app._ceGetCharacter ? app._ceGetCharacter(r.id) : null;
                if (ch && ch.worldview && ch.worldview.worldbookId === id) {
                    ch.worldview.worldbookId = 'wb_default';
                }
            });
            if (app._ceSaveEngine) app._ceSaveEngine();
        } catch (e) {}
        app.saveAll();
        app.renderWorldbookListWithToggle();
    });
},

archiveFilterType: 'all',
archiveFilterRole: null,
archiveBackTarget: 'settings',
_arDraft: null,
_arEditingId: null,
_arTierTouched: false,

_archiveTypeMeta: {
    world:     { label: '世界包', hint: '一个世界的背景设定：时代、地理、势力、规则、术语…多个角色共用。' },
    character: { label: '角色包', hint: '这个角色的正史：主线、个人线、常驻约会、卡面剧情。' },
    story:     { label: '故事包', hint: '平行世界/AU：自带“世界版本＋角色版本＋关系”。日常聊天不读，只在剧本里手动启用。' }
},
_archiveTierMeta: {
    resident: { label: '常驻', hint: '精炼后的核心内容，平时也会带上（极少，注意 token）。' },
    onDemand: { label: '按需', hint: '平时沉睡，聊到相关内容时按召回词取出（推荐正史素材）。' },
    cold:     { label: '冷藏', hint: '几乎不碰；只有在剧本/文章里手动激活这包才生效（推荐平行故事）。' }
},

openArchivePage: function(roleId) {
    this.archiveFilterRole = (roleId === null || roleId === undefined) ? null : String(roleId);
    this.archiveFilterType = 'all';
    this.archiveBackTarget = this.archiveFilterRole ? 'character-archive-view' : 'settings';
    this.navigateTo('archive-library-view');
},

archiveShowPage: function() {
    var self = this;
    var back = document.getElementById('archive-back-btn');
    if (back) back.onclick = function() {
        if (self.archiveBackTarget === 'character-archive-view') {
            // 回到角色档案（刷新到该角色页）
            app.navigateTo('character-archive-view');
            if (self.archiveFilterRole && app.caOpenProfile) {
                setTimeout(function() { app.caOpenProfile(self.archiveFilterRole); }, 120);
            }
        } else {
            app.navigateTo('settings');
        }
    };
    this.archiveEnsureLoaded().then(function() {
        self.archiveRenderFilters();
        self.archiveRenderList();
    });
},

archiveRenderFilters: function() {
    var self = this;
    var box = document.getElementById('archive-filter');
    if (!box) return;
    var tabs = [
        { k: 'all', t: '全部' },
        { k: 'world', t: '世界包' },
        { k: 'character', t: '角色包' },
        { k: 'story', t: '故事包' }
    ];
    var roleName = '';
    if (this.archiveFilterRole) {
        roleName = this._archiveRoleName(this.archiveFilterRole);
    }
    var html = '';
    if (roleName) {
        html += '<button type="button" class="ar-on" onclick="app.openArchivePage(null)" style="display:inline-flex;align-items:center;gap:4px;">只看 ' + esc(roleName) + '<svg class="ui-icon" aria-hidden="true"><use href="#ui-close"></use></svg></button>';
    }
    tabs.forEach(function(tb) {
        html += '<button type="button" class="' + (!roleName && self.archiveFilterType === tb.k ? 'ar-on' : '') + '" onclick="app.archiveSetFilter(\'' + tb.k + '\')">' + tb.t + '</button>';
    });
    box.innerHTML = html;
},

archiveSetFilter: function(k) {
    this.archiveFilterType = k;
    this.archiveRenderFilters();
    this.archiveRenderList();
},

_archiveRoleName: function(id) {
    var r = (this.roles || []).find(function(x) { return String(x.id) === String(id); });
    if (r) return r.name || ('角色' + id);
    if (this._ceName) { try { return this._ceName(id); } catch (e) {} }
    return '角色' + id;
},

archiveRenderList: function() {
    var self = this;
    var box = document.getElementById('archive-list');
    if (!box) return;
    var list = (this.archivePacks || []).slice();
    if (this.archiveFilterRole) {
        var rid = String(this.archiveFilterRole);
        list = list.filter(function(p) {
            if (p.type === 'world') return true; // 世界包跨角色共享
            return (p.roleIds || []).map(String).indexOf(rid) !== -1;
        });
    }
    if (this.archiveFilterType && this.archiveFilterType !== 'all') {
        list = list.filter(function(p) { return p.type === self.archiveFilterType; });
    }
    list.sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    if (!list.length) {
        var msg = this.archiveFilterRole ? '这个角色还没有素材包。\n点右上角 + 导入卡面/日卡/背景原文。' : '档案馆是空的。\n点右上角 + 新建一个世界包 / 角色包 / 故事包。';
        box.innerHTML = '<div class="ar-empty">' + esc(msg).replace(/\n/g, '<br>') + '</div>';
        return;
    }
    box.innerHTML = list.map(function(p) {
        var tm = self._archiveTypeMeta[p.type] || { label: '素材' };
        var canonTag = p.canon ? '<span class="ar-tag ar-canon">正史</span>' : '<span class="ar-tag ar-au">平行</span>';
        var tierTag = p.tier === 'cold' ? '<span class="ar-tag ar-cold">冷藏</span>' : (p.tier === 'resident' ? '<span class="ar-tag">常驻</span>' : '<span class="ar-tag">按需</span>');
        var roles = (p.roleIds || []).map(function(id) { return self._archiveRoleName(id); }).join('、');
        var metaParts = [];
        if (p.source) metaParts.push(esc(p.source));
        if (roles) metaParts.push('关联：' + esc(roles));
        if (p.tier) metaParts.push((self._archiveTierMeta[p.tier] || {}).label || '');
        var summary = (p.summary || '').trim();
        if (!summary) {
            // 没写摘要时，用正文开头占位，仍然折叠
            summary = (p.content || '').replace(/\s+/g, ' ').slice(0, 120);
        }
        return '<div class="ar-card" onclick="app.openArchiveEditor(\'' + escJs(p.id) + '\')">' +
            '<div class="ar-top"><span class="ar-name">' + esc(p.name || '未命名') + '</span>' +
            '<span class="ar-tag">' + tm.label + '</span>' + canonTag + tierTag + '</div>' +
            (metaParts.length ? '<div class="ar-meta">' + metaParts.join(' · ') + '</div>' : '') +
            '<div class="ar-summary">' + esc(summary || '（暂无摘要，点进去填写）') + '</div>' +
            '</div>';
    }).join('');
},

_archiveNewDraft: function(p) {
    var d = {
        id: p ? p.id : 'ar_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
        name: p ? (p.name || '') : '',
        source: p ? (p.source || '') : '',
        type: p ? (p.type || 'world') : 'world',
        canon: p ? !!p.canon : true,
        roleIds: p ? (p.roleIds || []).map(String) : [],
        tier: p ? (p.tier || 'onDemand') : 'onDemand',
        tags: p ? (p.tags || '') : '',
        recallWords: p ? (p.recallWords || '') : '',
        summary: p ? (p.summary || '') : '',
        content: p ? (p.content || '') : ''
    };
    return d;
},

openArchiveEditor: function(id) {
    var self = this;
    this.archiveEnsureLoaded().then(function() {
        var p = id ? (self.archivePacks || []).find(function(x) { return x.id === id; }) : null;
        self._arEditingId = p ? p.id : null;
        self._arDraft = self._archiveNewDraft(p);
        self._arTierTouched = !!p; // 已有包不自动改档位；新建包在选类型时给默认档
        self._arRenderEditor(p);
        document.getElementById('archive-editor-mask').style.display = 'flex';
    });
},

_arRenderEditor: function(p) {
    var self = this;
    var d = this._arDraft;
    var tm = this._archiveTypeMeta;
    function seg(group, opts) {
        return '<div class="ar-seg" data-seg="' + group + '">' + opts.map(function(o) {
            return '<button type="button" data-seg="' + group + '" data-val="' + o.k + '" class="' + (d[group] === o.k ? 'ar-on' : '') + '" onclick="app._archiveSetSeg(\'' + group + '\',\'' + o.k + '\')">' + o.t + '</button>';
        }).join('') + '</div>';
    }
    var roleChips = (this.roles || []).filter(function(r) { return !r.isSystem; }).map(function(r) {
        var on = d.roleIds.map(String).indexOf(String(r.id)) !== -1;
        return '<span class="ar-role-chip ' + (on ? 'ar-on' : '') + '" data-role="' + r.id + '" onclick="app._archiveToggleRole(\'' + escJs(String(r.id)) + '\')">' + esc(r.name) + '</span>';
    }).join('');
    var typeHint = (tm[d.type] || {}).hint || '';
    var tierHint = (this._archiveTierMeta[d.tier] || {}).hint || '';
    var auWarn = (d.type === 'story' && !d.canon)
        ? '<div style="font-size:11px;color:#9c6b7d;line-height:1.6;border:1px solid rgba(156,107,125,.35);border-radius:10px;padding:8px 10px;">平行故事不会进入日常聊天记忆；只有在剧本/文章里手动启用这包时才会生效。</div>'
        : '';
    var html = '<div class="ar-box">' +
        '<div class="ar-box-head"><span>' + (p ? '编辑素材包' : '新建素材包') + '</span><button type="button" class="ar-box-x" onclick="app._archiveCloseEditor()">×</button></div>' +
        '<div class="ar-box-body">' +
            '<div><label>名称（卡名 / 世界名 / 故事名）</label><input class="ar-f" id="ar-name" value="' + esc(d.name) + '" placeholder="填写世界、角色或故事包的名称"></div>' +
            '<div><label>来源作品（可空）</label><input class="ar-f" id="ar-source" value="' + esc(d.source) + '" placeholder="填写来源作品，原创可留空"></div>' +
            '<div><label>类型</label>' + seg('type', [{k:'world',t:'世界包'},{k:'character',t:'角色包'},{k:'story',t:'故事包'}]) +
                '<div style="font-size:11px;color:var(--text-light);margin-top:6px;line-height:1.6;">' + esc(typeHint) + '</div></div>' +
            '<div><label>归属</label>' + seg('canon', [{k:'true',t:'正史'},{k:'false',t:'平行 / AU'}]) +
                '<div style="font-size:11px;color:var(--text-light);margin-top:6px;line-height:1.6;">正史是这个世界/角色真实发生的事；平行是另一条世界线，不写进日常。</div></div>' +
            '<div><label>调用档位</label>' + seg('tier', [{k:'resident',t:'常驻'},{k:'onDemand',t:'按需'},{k:'cold',t:'冷藏'}]) +
                '<div style="font-size:11px;color:var(--text-light);margin-top:6px;line-height:1.6;">' + esc(tierHint) + '</div></div>' +
            auWarn +
            '<div><label>关联角色（世界包可留空，代表全角色共用）</label><div class="ar-roles">' + roleChips + '</div></div>' +
            '<div><label>标签（用逗号或空格分隔，可空）</label><input class="ar-f" id="ar-tags" value="' + esc(d.tags) + '" placeholder="填写便于分类的标签"></div>' +
            '<div><label>召回词（聊到这些词时更容易取出本包，用逗号分隔，可空）</label><input class="ar-f" id="ar-recall" value="' + esc(d.recallWords) + '" placeholder="填写用于取出本包的关键词"></div>' +
            '<div><label>一句话摘要（列表和检索用，建议 50 字内）</label><textarea class="ar-f" id="ar-summary" rows="2" style="height:auto;" placeholder="这包讲了什么、在什么场景下该用">' + esc(d.summary) + '</textarea></div>' +
            '<div><label>原文（卡面/日卡/设定正文，可直接整段粘贴；只会按需取出，不会全文塞进聊天）</label><textarea class="ar-f" id="ar-content" rows="10" placeholder="把原文粘在这里，多长都可以。"></textarea></div>' +
        '</div>' +
        '<div class="ar-box-foot">' +
            (p ? '<button type="button" class="ar-del" onclick="app._archiveDelete(\'' + escJs(p.id) + '\')">删除</button>' : '') +
            '<button type="button" class="ar-btn ar-cancel" onclick="app._archiveCloseEditor()">取消</button>' +
            '<button type="button" class="ar-btn ar-save" onclick="app._archiveSave()">保存</button>' +
        '</div>' +
        '</div>';
    var mask = document.getElementById('archive-editor-mask');
    mask.innerHTML = html;
    // 原文可能很大，单独赋值避免放进 value 属性转义
    var contentArea = document.getElementById('ar-content');
    if (contentArea) contentArea.value = d.content;
},

_archiveSetSeg: function(group, val) {
    if (!this._arDraft) return;
    if (group === 'canon') { this._arDraft.canon = (val === 'true'); }
    else if (group === 'tier') { this._arDraft.tier = val; this._arTierTouched = true; }
    else { this._arDraft[group] = val; }
    // 新建包时，类型决定默认档位；故事默认冷藏，世界/角色默认按需
    if (group === 'type' && !this._arTierTouched) {
        this._arDraft.tier = (val === 'story') ? 'cold' : 'onDemand';
    }
    // 新建包时，故事默认平行，世界/角色默认正史
    if (group === 'type') {
        this._arDraft.canon = (val !== 'story');
    }
    var mask = document.getElementById('archive-editor-mask');
    mask.querySelectorAll('[data-seg]').forEach(function(b) {
        var g = b.getAttribute('data-seg');
        var v = b.getAttribute('data-val');
        var cur = (g === 'canon') ? (app._arDraft.canon ? 'true' : 'false') : app._arDraft[g];
        b.classList.toggle('ar-on', String(cur) === String(v));
    });
    // 类型/档位提示与 AU 警告需要刷新
    var pack = this._arEditingId ? this.archivePacks.find(function(x) { return x.id === app._arEditingId; }) : null;
    // 重绘会重建输入框，先把所有已输入的文本暂存进草稿
    var _ids = { 'ar-name': 'name', 'ar-source': 'source', 'ar-tags': 'tags', 'ar-recall': 'recallWords', 'ar-summary': 'summary', 'ar-content': 'content' };
    Object.keys(_ids).forEach(function(eid) {
        var el = document.getElementById(eid);
        if (el) app._arDraft[_ids[eid]] = el.value;
    });
    this._arRenderEditor(pack);
},

_archiveToggleRole: function(id) {
    if (!this._arDraft) return;
    var a = this._arDraft.roleIds;
    var i = a.map(String).indexOf(String(id));
    var chip = document.querySelector('#archive-editor-mask [data-role="' + id + '"]');
    if (i === -1) { a.push(String(id)); if (chip) chip.classList.add('ar-on'); }
    else { a.splice(i, 1); if (chip) chip.classList.remove('ar-on'); }
},

_archiveCloseEditor: function() {
    document.getElementById('archive-editor-mask').style.display = 'none';
    this._arDraft = null;
    this._arEditingId = null;
},

_archiveCollectDraft: function() {
    var d = this._arDraft;
    d.name = (document.getElementById('ar-name').value || '').trim();
    d.source = (document.getElementById('ar-source').value || '').trim();
    d.tags = (document.getElementById('ar-tags').value || '').trim();
    d.recallWords = (document.getElementById('ar-recall').value || '').trim();
    d.summary = (document.getElementById('ar-summary').value || '').trim();
    d.content = (document.getElementById('ar-content').value || '').trim();
    return d;
},

_archiveSave: function() {
    var self = this;
    var d = this._archiveCollectDraft();
    if (!d.name) { this.showModal('提示', '请先填写名称', '知道啦'); return; }
    var now = Date.now();
    var existing = (this.archivePacks || []).find(function(x) { return x.id === d.id; });
    var pack = {
        id: d.id, name: d.name, source: d.source, type: d.type, canon: !!d.canon,
        roleIds: d.roleIds || [], tier: d.tier || 'onDemand',
        tags: d.tags, recallWords: d.recallWords, summary: d.summary, content: d.content,
        createdAt: existing ? (existing.createdAt || now) : now, updatedAt: now
    };
    this.archiveStore.put(pack).then(function() {
        if (existing) {
            var idx = self.archivePacks.indexOf(existing);
            if (idx !== -1) self.archivePacks[idx] = pack;
        } else {
            self.archivePacks.push(pack);
        }
        self._archiveCloseEditor();
        self.archiveRenderList();
    }).catch(function() {
        self.showModal('保存失败', '档案馆内容可能太大，请稍后重试。', '知道啦');
    });
},

_archiveDelete: function(id) {
    var self = this;
    this.showModal('确认删除', '删除后这包原文、摘要和标签都会移除，此操作不可恢复。', '确定删除', function() {
        self.archiveStore.remove(id).then(function() {
            self.archivePacks = (self.archivePacks || []).filter(function(x) { return x.id !== id; });
            self._archiveCloseEditor();
            self.archiveRenderList();
        }).catch(function() {
            self.showModal('删除失败', '请稍后重试。', '知道啦');
        });
    });
},


    applyBackgrounds() {
    var styleEl = $('dynamic-bg-style');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'dynamic-bg-style';
        document.head.appendChild(styleEl);
    }
    styleEl.innerHTML = '';
    var css = '';
    var bgHomeId = app.user.bgHome;
    var bgChatId = app.user.bgChat;
    var loadCount = 0;
    var totalCount = (bgHomeId ? 1 : 0) + (bgChatId ? 1 : 0);
    if (!totalCount) return;
    function finish() {
        loadCount++;
        if (loadCount >= totalCount) {
            styleEl.innerHTML = css;
        }
    }
    if (bgHomeId) {
        app.imageDB.get(bgHomeId).then(function(data) {
            if (data) {
                css += '#home-view { background: url(' + data + ') center/cover fixed !important; }';
            }
            finish();
        }).catch(function() { finish(); });
    }
    if (bgChatId) {
        app.imageDB.get(bgChatId).then(function(data) {
            if (data) {
                css += '#chat-detail-messages { background: url(' + data + ') center/cover fixed !important; }';
                css += '#chat-detail-view .chat-bottom-bar, #chat-detail-view .chat-input-area { background: var(--bg-main) !important; z-index: 10; }';
            }
            finish();
        }).catch(function() { finish(); });
    }
},
    
checkDailyLifeEvents: function() {
    var today = app._ceLocalDayKey();
    var roles = app.roles.filter(function(r) { return !r.isSystem && r.id !== 1; });
    for (var i = 0; i < roles.length; i++) {
        var role = roles[i];
        if (!app._ceGetBehaviorValue(role, 'autoLifeUpdate')) continue;
        var lastEvent = role.lastLifeEventDate || '';
        var daysSinceEvent = app._ceDaysSinceDate(lastEvent);
        var minimumDays = app._ceGetBehaviorFrequency(role, 'autoLifeUpdateMinDays');
        if (lastEvent === today) continue;
        if (daysSinceEvent !== null && daysSinceEvent < minimumDays) continue;
        // 触发生活事件；同一角色请求尚未结束时不重复发起。
        app._lifeEventLocks = app._lifeEventLocks || {};
        if (app._lifeEventLocks[String(role.id)]) continue;
        app._lifeEventLocks[String(role.id)] = true;
        app.generateLifeEvent(role);
    }
},

generateLifeEvent: function(role) {
    if (!app.config.key) { if (app._lifeEventLocks) delete app._lifeEventLocks[String(role.id)]; return; }
    var prompt = '你是' + app._ceName(role) + '。' + app._cePrompt(role) + '\n根据你的人设和当前状态（心情：' + ((app._ceState(role) || {}).mood || '无') + '，烦恼：' + ((app._ceState(role) || {}).concern || '无') + '），生成一个今天发生的日常生活事件（一句话，不超过30字）。事件可以是开心、烦恼、意外、期待等。输出格式：事件描述|新心情|新烦恼（如果没有烦恼就写“无”）|你的内心独白（一句话，不超过20字）。例如：收到一封老朋友的来信|开心|无|好久没联系了，真想念她';
    var cfg = app.config;
    app.requestTextAPI(cfg, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: '你是角色生活模拟器。' }, { role: 'user', content: prompt }] })
    })
    .then(function(r) { return r.json(); })
    .then(function(d) {
        var reply = d.choices?.[0]?.message?.content || '';
        var parts = reply.split('|');
        var eventText = parts[0] ? parts[0].trim() : '今天过得还不错';
        var newMood = parts[1] ? parts[1].trim() : '平静';
        var newConcern = parts[2] ? parts[2].trim() : '无';
        var innerVoice = parts[3] ? parts[3].trim() : '心里有点想法';
        if (newConcern === '无') newConcern = '';
        // 更新角色状态：Character Engine 是正式 State 唯一写入源
        role.lastLifeEventDate = app._ceLocalDayKey();
        // 插入系统消息（内容包含事件+心声，供弹窗显示）
        var msgContent = '【生活事件】' + app._ceName(role) + '：' + eventText + '\n━━━\n💭 ' + innerVoice + '\n━━━\n心情更新：' + newMood + (newConcern ? '，烦恼：' + newConcern : '');
        app.insertSystemMessage(role.id, msgContent);
        // 第三阶段：生活事件 → CE State / Mood History / 必要时 LTM；旧日志仍保留在 CE legacy 日志兼容区。
        app._ceRuntimeUpdateState(role.id, { mood: newMood, concern: newConcern, innerThought: innerVoice }, 'life_event');
        app._ceRuntimeProcessLifeEvent(role.id, eventText);
        app._ceRuntimeConsolidateMemory(role.id);
        app._ceWriteCharacter(role.id, function(c) {
            var logs = app._ceLogStore(c);
            logs.unshift({ id: Date.now().toString() + '_' + Math.random().toString(36).substr(2, 6), text: '生活事件：' + eventText + '（心情→' + newMood + '）', timestamp: new Date().toISOString() });
            if (logs.length > 30) logs.splice(0, logs.length - 30);
        });
        app.saveAll();
        if (app._lifeEventLocks) delete app._lifeEventLocks[String(role.id)];
        // 如果当前正在聊天页面，刷新消息
        if (app.currentView === 'chat-detail' && app.activeRoleId === role.id) {
            app.renderChatMessages();
        }
    })
    .catch(function(e) { if (app._lifeEventLocks) delete app._lifeEventLocks[String(role.id)]; console.warn('生活事件生成失败', e); });
},

// 互动心情更新（聊天后触发）


// 插入系统消息（居中、可点击）
insertSystemMessage: function(roleId, text) {
    if (!app.chats[roleId]) app.chats[roleId] = [];
    var msg = {
        sender: 'system',
        msgType: 'system_event',
        content: { text: text },
        ts: Date.now()
    };
    app.chats[roleId].push(msg);
    app.saveAll();
    // 如果当前显示此角色聊天，刷新
    if (app.currentView === 'chat-detail' && app.activeRoleId === roleId) {
        app.renderChatMessages();
    }
},

// 当用户切换下拉框时，自动填入对应的 API_PRESETS 数据
onTextProviderChange: function() {
    var provider = document.getElementById('text-api-provider').value;
    if (API_PRESETS[provider]) {
        document.getElementById('text-api-url').value = API_PRESETS[provider].url;
        document.getElementById('text-api-model').value = API_PRESETS[provider].models[0] || '';
        document.getElementById('text-api-model').placeholder = provider === 'doubao' ? '填写火山方舟控制台的接入点 ID（ep-...）' : (provider === 'siliconflow' ? '填写硅基流动模型广场里的完整模型 ID（例如 doubao...）' : (provider === 'gemini' ? '填写 Gemini 模型名，例如 gemini-2.5-flash' : (provider === 'openai' ? '填写 OpenAI 模型名，例如 gpt-4o-mini' : '填写该服务商支持的模型名称')));
    } else {
        document.getElementById('text-api-url').value = '';
        document.getElementById('text-api-model').value = '';
    }
},

// 保存文字 API 配置
saveTextAPIConfig: function() {
    var provider = document.getElementById('text-api-provider').value;
    var url = document.getElementById('text-api-url').value.trim();
    var key = document.getElementById('text-api-key').value.trim();
    var model = document.getElementById('text-api-model').value.trim();
    
    if (!url || !key || !model) {
        app.showModal('提示', '请填写完整的 API 配置', '确定');
        return;
    }

    // Base URL 必须按服务商原样保存；不能统一补 /v1（智谱使用 /v4，Gemini 使用 /v1beta/openai）
    url = url.trim().replace(/\/+$/, '');

    app.config.provider = provider;
    app.config.url = url;
    app.config.key = key;
    app.config.model = model;
    app.saveAll();
    
    // 更新设置页显示
    var statusEl = document.getElementById('settings-chat-model-status');
    if (statusEl) {
        var modelShort = model.split('-')[0];
        statusEl.innerText = modelShort.length > 12 ? modelShort.substring(0, 10) + '…' : modelShort;
        statusEl.classList.remove('settings-status-none');
    }
    
    app.showModal('保存成功', 'API 配置已更新', '确定');
},


// 加载当前配置到输入框（在进入页面时调用）
loadTextAPIConfig: function() {
    var providerInput = document.getElementById('text-api-provider');
    var urlInput = document.getElementById('text-api-url');
    var keyInput = document.getElementById('text-api-key');
    var modelInput = document.getElementById('text-api-model');
    
    if (providerInput && app.config.provider) providerInput.value = app.config.provider;
    if (urlInput && app.config.url) urlInput.value = app.config.url;
    if (keyInput && app.config.key) keyInput.value = app.config.key;
    if (modelInput && app.config.model) modelInput.value = app.config.model;
},


// 测试文字 API
testTextAPI: function() {
    var url = document.getElementById('text-api-url').value.trim();
    var key = document.getElementById('text-api-key').value.trim();
    var model = document.getElementById('text-api-model').value.trim();
    if (!key) { app.showModal('提示', '请先填写 API Key', '知道啦'); return; }

    // 测试地址与保存地址采用同一规则：只去掉末尾斜杠，不擅自补版本路径
    url = url.replace(/\/+$/, '');

    // 测试使用临时配置，不覆盖当前已保存的 API 设置
    var testCfg = { url: url, key: key, model: model };
    var mask = document.getElementById('p-modal-mask');
    var titleEl = document.getElementById('p-modal-title');
    var bodyEl = document.getElementById('p-modal-body');
    var cancelBtn = document.getElementById('p-btn-cancel');
    var confirmBtn = document.getElementById('p-btn-confirm');
    var abortController = new AbortController();
    var signal = abortController.signal;
    titleEl.textContent = '正在测试中...';
    bodyEl.textContent = '';
    bodyEl.style.fontSize = '14px';
    bodyEl.style.textAlign = 'center';
    cancelBtn.style.display = '';
    cancelBtn.textContent = '取消';
    cancelBtn.style.background = 'var(--text-main)';
    cancelBtn.style.color = 'var(--bg-container)';
    confirmBtn.style.display = 'none';
    app.openModal(mask);
    cancelBtn.onclick = function() { abortController.abort(); app.closeModal(mask); };
    app.requestTextAPI(testCfg, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({ model: model, messages: [{ role: 'user', content: '回复"连接成功"四个字' }] }),
        signal: signal
    })
    .then(r => r.json())
    .then(d => {
        if (d.choices && d.choices[0] && d.choices[0].message) {
            titleEl.textContent = 'API配置成功';
            bodyEl.textContent = '等你好久啦(>"<)';
            cancelBtn.style.display = 'none';
            confirmBtn.style.display = '';
            confirmBtn.textContent = '确定';
            confirmBtn.onclick = () => app.closeModal(mask);
        } else {
            titleEl.textContent = '配置失败';
            bodyEl.textContent = app.translateAPIError(JSON.stringify(d));
            bodyEl.style.fontSize = '13px';
            bodyEl.style.color = 'var(--text-sub)';
            bodyEl.style.textAlign = 'left';
            cancelBtn.style.display = 'none';
            confirmBtn.style.display = '';
            confirmBtn.textContent = '确定';
            confirmBtn.onclick = () => app.closeModal(mask);
        }
    })
    .catch(e => {
        if (e.name === 'AbortError') return;
        titleEl.textContent = '配置失败';
        bodyEl.textContent = app.translateAPIError(e.message || '网络错误');
        bodyEl.style.fontSize = '13px';
        bodyEl.style.color = 'var(--text-sub)';
        bodyEl.style.textAlign = 'left';
        cancelBtn.style.display = 'none';
        confirmBtn.style.display = '';
        confirmBtn.textContent = '确定';
        confirmBtn.onclick = () => app.closeModal(mask);
    });
},
  
saveMinimaxConfig: function() {
    var baseUrl = (document.getElementById('minimax-base-url').value.trim() || 'https://api.minimax.chat').replace(/\/+$/, '');
    var groupId = document.getElementById('minimax-group-id').value.trim();
    var apiKey = document.getElementById('minimax-api-key').value.trim();
    var model = document.getElementById('minimax-model').value;
    if (!groupId || !apiKey) {
        app.showModal('提示', '请填写完整的 MiniMax 配置', '确定');
        return;
    }
    localStorage.setItem('minimax_base_url', baseUrl);
    localStorage.setItem('minimax_group_id', groupId);
    localStorage.setItem('minimax_api_key', apiKey);
    localStorage.setItem('minimax_model', model);
    app.showModal('保存成功', 'MiniMax 配置已保存', '确定');
},
testMinimaxConfig: function() {
    var baseUrl = (document.getElementById('minimax-base-url').value.trim() || localStorage.getItem('minimax_base_url') || 'https://api.minimax.chat').replace(/\/+$/, '');
    var groupId = document.getElementById('minimax-group-id').value.trim() || localStorage.getItem('minimax_group_id') || '';
    var apiKey = document.getElementById('minimax-api-key').value.trim() || localStorage.getItem('minimax_api_key') || '';
    if (!groupId || !apiKey) {
        app.showModal('提示', '请先填写 Group ID 和 API Key', '确定');
        return;
    }
    app.showModal('测试中', '正在连接 MiniMax API...', '确定');
    var testText = '连接成功';
    app.requestMiniMaxTTS({
        method: 'POST',
        body: JSON.stringify({
            model: document.getElementById('minimax-model').value || 'speech-02-turbo',
            text: testText,
            voice_setting: {
                voice_id: 'male-qn-qingse'
            },
            audio_setting: {
                format: 'mp3',
                sample_rate: 32000,
                bitrate: 128000
            },
        })
    }, { baseUrl: baseUrl, groupId: groupId, apiKey: apiKey })
    .then(function(res) {
        return res.text().then(function(text) {
            console.log('MiniMax 测试返回:', text);
            try {
                var json = JSON.parse(text);
                // 检查业务状态码
                if (json.base_resp && json.base_resp.status_code === 0) {
                    app.showModal('测试成功', 'MiniMax API 配置正确 ✨', '确定');
                } else {
                    var errMsg = json.base_resp ? json.base_resp.status_msg : (json.message || json.msg || '未知错误');
                    app.showModal('测试失败', 'MiniMax 返回错误: ' + errMsg, '确定');
                }
            } catch(e) {
                // 如果返回的不是 JSON，可能直接是音频数据（但测试时只传短文本，应该返回 JSON）
                app.showModal('测试失败', '返回数据格式异常，请检查配置', '确定');
            }
        });
    })
    .catch(function(e) {
        app.showModal('测试失败', '网络错误: ' + e.message, '确定');
    });
},
loadMinimaxConfig: function() {
    var baseUrlInput = document.getElementById('minimax-base-url');
    var groupIdInput = document.getElementById('minimax-group-id');
    var apiKeyInput = document.getElementById('minimax-api-key');
    var modelSelect = document.getElementById('minimax-model');
    var baseUrl = localStorage.getItem('minimax_base_url') || 'https://api.minimax.chat';
    var groupId = localStorage.getItem('minimax_group_id') || '';
    var apiKey = localStorage.getItem('minimax_api_key') || '';
    var model = localStorage.getItem('minimax_model') || 'speech-02-turbo';
    if (baseUrlInput) baseUrlInput.value = baseUrl;
    if (groupIdInput) groupIdInput.value = groupId;
    if (apiKeyInput) apiKeyInput.value = apiKey;
    if (modelSelect) modelSelect.value = model;
    var statusEl = document.getElementById('settings-tts-status');
    if (statusEl) {
        if (groupId && apiKey) {
            statusEl.innerText = '已配置';
            statusEl.classList.remove('settings-status-none');
        } else {
            statusEl.innerText = '未配置';
            statusEl.classList.add('settings-status-none');
        }
    }
},

updateSettingsStatus: function() {
    var groupId = localStorage.getItem('minimax_group_id') || '';
    var apiKey = localStorage.getItem('minimax_api_key') || '';
    var statusEl = document.getElementById('settings-tts-status');
    if (statusEl) {
        if (groupId && apiKey) {
            statusEl.innerText = '已配置';
            statusEl.classList.remove('settings-status-none');
        } else {
            statusEl.innerText = '未配置';
            statusEl.classList.add('settings-status-none');
        }
    }
},

    clearBackgrounds() {
        app.user.bgHome = '';
        app.user.bgChat = '';
        app.saveAll();
        app.applyBackgrounds();
        app.showModal('已恢复', '背景已恢复为系统默认配色 ✨', '确定');
    },

checkDailyLog: function() {
    var lastLogDate = localStorage.getItem('last_daily_log_date');
    var today = new Date().toDateString();
    if (lastLogDate === today) return;
    var roles = app.roles.filter(function(r) { return !r.isSystem && r.id !== 1; });
    if (roles.length === 0) return;
    if (!app.config.key) return;
    setTimeout(function() { app.generateDailyLogs(roles); }, 3000);
},
generateDailyLogs: async function(roles) {
    for (var idx = 0; idx < roles.length; idx++) {
        var role = roles[idx];
        var yesterdayMsgs = (app.chats[role.id] || []).filter(function(m) {
            var d = new Date(m.ts);
            var today = new Date();
            var yesterday = new Date(today.getTime() - 86400000);
            return d.toDateString() === yesterday.toDateString();
        });
        if (yesterdayMsgs.length === 0) continue;
        var conversation = '';
        for (var i = 0; i < yesterdayMsgs.length && i < 20; i++) {
            var m = yesterdayMsgs[i];
            var speaker = m.type === 'user' ? (app.user.homeName || '用户') : app._ceName(role);
            conversation += speaker + ': ' + (m.text || '') + '\n';
        }
        var prompt = '根据以下对话，用一句话总结昨天发生的重要事件或情绪变化（不超过100字）。只输出总结，不要加任何前缀。';
        try {
            var cfg = app.config;
            var response;
// 统一使用 OpenAI 兼容格式
var res = await app.requestTextAPI(cfg, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
    body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: prompt }, { role: 'user', content: conversation }] })
});
var data = await res.json();
response = data.choices[0].message.content;
            if (response) {
                var summary = response.trim().substring(0, 100);
                app._ceWriteCharacter(role.id, function(c) {
                    var logs = app._ceLogStore(c);
                    logs.unshift({ id: Date.now().toString() + '_' + Math.random().toString(36).substr(2, 6), text: summary, timestamp: new Date().toISOString() });
                    if (logs.length > 30) logs.splice(0, logs.length - 30);
                });
                app.saveAll();
            }
        } catch(e) { console.warn(e); }
    }
    localStorage.setItem('last_daily_log_date', new Date().toDateString());
},


    initSplash() {
        var splash = $('js-splash-screen'); if (!splash) return;
        setTimeout(function() { splash.classList.add('gale-hit'); }, 700);
        setTimeout(function() { splash.classList.add('fade-out'); splash.style.pointerEvents = 'none'; }, 2500);
        setTimeout(function() { if (splash.parentNode) splash.parentNode.removeChild(splash); }, 4000);
    },

startAutoGreetTimer: function() {
    // 统一主动互动调度器：启动后检查一次，前台运行期间每 30 分钟复查。
    // 各功能仍自行执行开关、冷却、每日去重与并发锁；这里不替代业务判断。
    if (app._proactiveSchedulerStarted) return;
    app._proactiveSchedulerStarted = true;
    try { app._ceAutoApprovePendingMemories(); } catch(e) { console.warn('auto approve memories', e); }
    setTimeout(function() {
        app.checkAndSendGreetings();
        app.checkProactivePhoneCalls();
        app.checkPendingMemoryOrganize();
    }, 3000);
    app._proactiveSchedulerInterval = setInterval(function() {
        if (document.visibilityState && document.visibilityState !== 'visible') return;
        app.checkAndSendGreetings();
        app.checkProactivePhoneCalls();
        app.checkPendingMemoryOrganize();
    }, 30 * 60 * 1000);
},

checkAndSendGreetings: function() {
    var roles = app.roles.filter(function(r) { return !r.isSystem && r.id !== 1; });
    var now = app._ceNow();
    var todayStr = app._ceLocalDayKey(now);
    // 收集所有符合条件的角色（达到各自的最低闲置间隔且今天没弹过）
    var eligibleRoles = [];
    for (var i = 0; i < roles.length; i++) {
        var role = roles[i];
        if (!app._ceGetBehaviorValue(role, 'proactiveMessage')) continue;
        if (!role.lastChatTime) continue;
        var daysSince = app._ceElapsedDays(role.lastChatTime, now);
        var minimumDays = app._ceGetBehaviorFrequency(role, 'proactiveMessageMinDays');
        if (daysSince === null || daysSince < minimumDays) continue;
        var lastGreetDate = role.lastGreetDate || '';
        if (lastGreetDate === todayStr) continue;
        if (app.currentView === 'chat-detail' && app.activeRoleId === role.id) continue;
        eligibleRoles.push(role);
    }
    // 如果多个角色同时满足，只弹第一个（避免刷屏）
    if (eligibleRoles.length > 0) {
        var role = eligibleRoles[0];
        app.generateGreetingMessage(role, app._ceElapsedDays(role.lastChatTime, now));
    }
},

// 主动电话：调度器只负责寻找候选角色；具体是否来电仍由角色情境判断决定。
checkProactivePhoneCalls: function() {
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    if (app.phone.active || app.phone.pendingIncoming || app._proactivePhoneCheckLock) return;
    if (app.currentView === 'phone-call' || app.currentView === 'phone-call-view') return;
    var modal = document.getElementById('p-modal-mask');
    if (modal && modal.style.display === 'flex') return;
    var activeEl = document.activeElement;
    if (app.currentView === 'chat-detail' && activeEl && (activeEl.id === 'chat-detail-input' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) return;
    if (!app.config || !app.config.key || !app.config.url || !app.config.model) return;
    var now = app._ceNow();
    var candidates = (app.roles || []).filter(function(role) {
        if (!role || role.isSystem || role.id === 1) return false;
        if (!app._ceGetBehaviorValue(role, 'proactivePhoneCall')) return false;
        var voice = app._ceGetVoice(role) || {};
        if (!voice.voiceId || !localStorage.getItem('minimax_group_id') || !localStorage.getItem('minimax_api_key')) return false;
        var chats = app.chats && app.chats[role.id] ? app.chats[role.id] : [];
        if (chats.filter(function(m) { return m && (m.sender === 'user' || m.sender === 'ai'); }).length < 4) return false;
        var lastInteraction = app._ceToTimestamp(role.lastChatTime);
        if (lastInteraction === null) return false;
        var idleDays = app._ceElapsedDays(lastInteraction, now);
        if (idleDays === null || idleDays < (6 / 24) || idleDays > 7) return false;
        var lastCompletedCall = role.lastProactivePhoneCallAt || null;
        if (lastCompletedCall && !app._ceHasElapsedDays(lastCompletedCall, app._ceGetBehaviorFrequency(role, 'proactivePhoneCallMinDays'), now)) return false;
        if (role.proactivePhoneCallSuppressedUntil && app._ceToTimestamp(role.proactivePhoneCallSuppressedUntil) > now) return false;
        var lastCheck = app._ceToTimestamp(role.lastProactivePhoneCheckAt);
        if (lastCheck !== null && now - lastCheck < 12 * 60 * 60 * 1000) return false;
        return true;
    });
    if (!candidates.length) return;
    var role = candidates[0];
    app._proactivePhoneCheckLock = true;
    role.lastProactivePhoneCheckAt = now;
    app.saveAll();
    var messages = (app.chats[role.id] || []).slice(-10).map(function(m) {
        var sender = m.sender === 'user' ? '用户' : (m.sender === 'ai' ? app._ceName(role) : '系统');
        var content = m.content;
        var text = typeof content === 'string' ? content : (content && (content.text || content.caption || content.content)) || m.text || '';
        return sender + '：' + String(text).replace(/\s+/g, ' ').slice(0, 260);
    }).filter(function(line) { return line.length > 3; }).join('\n');
    var character = app._ceGetCharacter(role.id) || {};
    var state = character.state || {};
    var intensity = app._ceGetPhoneCallIntensity(role);
    var prompt = '你是角色“' + app._ceName(role) + '”，请判断你此刻是否真的有自然、具体的理由主动打电话给用户。\n' +
        '角色设定：' + app._cePrompt(role) + '\n' +
        '当前心情：' + (state.mood || '未记录') + '\n当前状态：' + (state.concern || '未记录') + '\n内心想法：' + (state.innerThought || '未记录') + '\n' +
        '最近聊天：\n' + (messages || '暂无可用聊天内容') + '\n' +
        '主动程度设置：' + ({low:'低（只有很充分的理由才打）',medium:'中（有自然理由时可打）',high:'高（更愿意主动，但仍需具体理由）'}[intensity]) + '\n' +
        '规则：不要为了触发功能而编造理由；不要仅因为想聊天或间隔到了就打电话。只有当近期聊天或当前状态能支持一个具体、自然的来电动机时才选择 CALL。若没有明确理由，选择 NO_CALL。只输出一行 JSON：{"decision":"CALL"或"NO_CALL","reason":"简短的角色来电理由"}。理由不超过45个字。';
    app.requestTextAPI(app.config, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + app.config.key },
        body: JSON.stringify({ model: app.config.model, messages: [{ role: 'system', content: prompt }], temperature: 0.7 })
    }).then(function(res) { return res.text(); }).then(function(raw) {
        var data; try { data = JSON.parse(raw); } catch(e) { return null; }
        var content = data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '';
        if (!content) return null;
        content = String(content).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
        try { return JSON.parse(content); } catch(e) {
            var match = content.match(/\{[\s\S]*\}/);
            if (match) { try { return JSON.parse(match[0]); } catch(e2) {} }
            return null;
        }
    }).then(function(result) {
        if (!result || String(result.decision || '').toUpperCase() !== 'CALL') return;
        var probability = intensity === 'low' ? 0.35 : (intensity === 'high' ? 0.9 : 0.65);
        if (Math.random() > probability) return;
        app._showProactiveIncomingCall(role, String(result.reason || '').trim().slice(0, 45) || '突然想听听你的声音');
    }).catch(function(err) {
        console.warn('[PHONE] 主动来电判断失败：', err);
    }).then(function() {
        app._proactivePhoneCheckLock = false;
    });
},

_showProactiveIncomingCall: function(role, reason) {
    if (!role || app.phone.active || app.phone.pendingIncoming) return;
    var voice = app._ceGetVoice(role) || {};
    if (!voice.voiceId || !localStorage.getItem('minimax_group_id') || !localStorage.getItem('minimax_api_key')) return;
    var pending = { roleId: role.id, reason: reason, createdAt: app._ceNow(), callId: 'call_' + Date.now() };
    app.phone.pendingIncoming = pending;
    app.callRecords = app.callRecords || [];
    app.callRecords.push({ id: pending.callId, roleId: role.id, startTime: pending.createdAt, endTime: null, duration: 0, direction: 'incoming', status: 'ringing' });
    if (!app.chats[role.id]) app.chats[role.id] = [];
    app.chats[role.id].push({ sender: 'system', msgType: 'call_record', content: { callId: pending.callId, duration: 0, direction: 'incoming' }, ts: pending.createdAt });
    app.saveAll(); app.renderChatMessages(); app.renderPocketChatList();
    var mask = document.getElementById('p-modal-mask');
    if (mask) mask.classList.add('phone-incoming-modal');
    app.phone.incomingTimeout = setTimeout(function() {
        if (app.phone.pendingIncoming !== pending) return;
        var mask = document.getElementById('p-modal-mask');
        if (mask) { app.closeModal(mask); mask.classList.remove('phone-incoming-modal'); }
        app._dismissProactiveIncomingCall('timeout');
    }, 25000);
    var avatar = app._ceAvatar(role) || '';
    var avatarHtml = avatar ? '<img src="' + String(avatar).replace(/&/g,'&amp;').replace(/\"/g,'&quot;').replace(/</g,'&lt;') + '">' : '<span>' + esc((app._ceName(role) || '来电').charAt(0)) + '</span>';
    // 使用独立的来电卡片 DOM；showModal 的正文使用 innerText，不能直接传入 HTML。
    app.showModal(app._ceName(role) + ' 来电', '', '接听', function() { app.acceptProactivePhoneCall(); });
    var incomingBody = document.getElementById('p-modal-body');
    if (incomingBody) incomingBody.innerHTML = '<div class="phone-incoming-screen"><div class="phone-incoming-kicker">INCOMING CALL</div><div class="phone-incoming-avatar">' + avatarHtml + '</div><div class="phone-incoming-name">' + esc(app._ceName(role) || '角色') + '</div><div class="phone-incoming-reason">' + esc(reason || '突然想听听你的声音') + '</div><div class="phone-incoming-caption">正在呼叫你…</div></div>';
    var confirmBtn = document.getElementById('p-btn-confirm');
    if (confirmBtn) { confirmBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.8c.7-.4 1.6-.2 2 .5l1.7 3.1c.3.6.2 1.3-.3 1.8l-1.3 1.2a14 14 0 0 0 4.3 4.3l1.2-1.3c.5-.5 1.2-.6 1.8-.3l3.1 1.7c.7.4.9 1.3.5 2l-1 1.8c-.5.9-1.5 1.4-2.5 1.2C9.7 18.3 5.7 14.3 4.5 7.3c-.2-1 .3-2 1.2-2.5z"/></svg><span>接听</span>'; confirmBtn.setAttribute('aria-label','接听电话'); }
    var cancelBtn = document.getElementById('p-btn-cancel');
    if (cancelBtn) {
        cancelBtn.style.display = 'block';
        cancelBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg><span>拒绝</span>';
        cancelBtn.onclick = function() {
            var mask = document.getElementById('p-modal-mask');
            if (mask) { app.closeModal(mask); mask.classList.remove('phone-incoming-modal'); }
            app._dismissProactiveIncomingCall('rejected');
        };
    }
},

acceptProactivePhoneCall: function() {
    var pending = app.phone.pendingIncoming;
    if (!pending) return;
    clearTimeout(app.phone.incomingTimeout);
    app.phone.incomingTimeout = null;
    app.phone.pendingIncoming = null;
    var incomingMask = document.getElementById('p-modal-mask');
    if (incomingMask) { incomingMask.style.display = 'none'; incomingMask.classList.remove('phone-incoming-modal'); }
    var role = app.roles.find(function(r) { return String(r.id) === String(pending.roleId); });
    if (!role) return;
    var voice = app._ceGetVoice(role) || {};
    if (!voice.voiceId || !localStorage.getItem('minimax_group_id') || !localStorage.getItem('minimax_api_key')) {
        app.showModal('暂时无法接通', '这个角色的语音配置不完整，请检查 Voice ID 和 MiniMax 语音设置。', '知道啦');
        return;
    }
    role.lastProactivePhoneCallAttemptAt = app._ceNow();
    role.lastProactivePhoneCallAt = app._ceNow();
    role.proactivePhoneCallSuppressedUntil = null;
    app.saveAll();
    app.activeRoleId = role.id;
    var asrKey = localStorage.getItem('asr_key') || '';
    var asrBaseUrl = 'https://api.openai.com/v1';
    app.phone.roleId = role.id;
    app.phone.direction = 'incoming';
    app.phone.callId = pending.callId || ('call_' + Date.now());
    app.phone.speakQueue = [];
    app.phone.isSpeaking = false;
    app.phone.silenceCount = 0;
    app.phone.textMode = !app._phoneCanUseASR();
    app.phone.proactiveReason = pending.reason || '';
    app._bindAudioUnlock();
    var ctx = app._getAudioCtx();
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch(e) {} }
    app._phoneSetupUI(role);
    app._phoneSetStatus('正在接通…');
    app._phoneSetHalo('thinking');
    var closeBtn = document.getElementById('phone-close-btn');
    if (closeBtn) closeBtn.style.display = 'none';
    app.navigateTo('phone-call-view');
    app._phoneConnectCall();
},

_dismissProactiveIncomingCall: function(reason) {
    var pending = app.phone.pendingIncoming;
    clearTimeout(app.phone.incomingTimeout);
    app.phone.incomingTimeout = null;
    app.phone.pendingIncoming = null;
    var incomingMask = document.getElementById('p-modal-mask');
    if (incomingMask) incomingMask.classList.remove('phone-incoming-modal');
    if (!pending) return;
    var role = app.roles.find(function(r) { return String(r.id) === String(pending.roleId); });
    if (!role) return;
    var now = app._ceNow();
    role.lastProactivePhoneCallAttemptAt = now;
    role.proactivePhoneCallSuppressedUntil = now + 12 * 60 * 60 * 1000;
    role.lastProactivePhoneCallOutcome = reason === 'rejected' ? 'rejected' : 'timeout';
    var missedRecord = (app.callRecords || []).find(function(r) { return r.id === pending.callId; });
    if (missedRecord) { missedRecord.status = reason === 'rejected' ? 'rejected' : 'missed'; missedRecord.endTime = now; missedRecord.duration = 0; }
    var roleMsgs = app.chats[role.id] || [];
    var incomingMsg = roleMsgs.find(function(m) { return m.msgType === 'call_record' && m.content && m.content.callId === pending.callId; });
    if (incomingMsg) { incomingMsg.content.status = reason === 'rejected' ? 'rejected' : 'missed'; incomingMsg.ts = now; }
    app.saveAll(); app.renderChatMessages(); app.renderPocketChatList();
},

generateGreetingMessage: function(role, daysSince) {
    // 如果没有配置 API Key，不弹
    if (!app.config.key) return;
    // 【链路A】空闲主动问候：读取“主动发消息”开关，关闭则跳过 API 调用（节省 token）
    if (!app._ceGetBehaviorValue(role, 'proactiveMessage')) return;
    app._greetingLocks = app._greetingLocks || {};
    var greetingLockKey = String(role.id);
    if (app._greetingLocks[greetingLockKey]) return;
    app._greetingLocks[greetingLockKey] = true;
    
    var prompt = '你是' + app._ceName(role) + '。' + app._cePrompt(role) + 
        '\n你有一段时间没和用户聊天了。' +
        '\n根据你的人设，发一条消息给他。' +
        '\n要求：' +
        '\n- 像真人一样自然，可以说任何话' +
        '\n- 不要强行提“你几天没理我”' +
        '\n- 不要用括号动作' +
        '\n- 长度 1-30 个字' +
        '\n- 直接输出消息内容，不要加任何前缀或引号';
    
    var self = this;
var cfg = this.config;

var fetchFunc = app.requestTextAPI(cfg, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
    body: JSON.stringify({ model: cfg.model, messages: [{ role: 'system', content: prompt }] })
}).then(function(r) { return r.json(); }).then(function(d) {
    return d.choices?.[0]?.message?.content || '';
});
    
    fetchFunc.then(function(reply) {
        if (!reply) return;
        // 清理可能残留的标点或引号
        var cleanReply = reply.replace(/["']/g, '').trim();
        if (cleanReply.length === 0) return;
        if (cleanReply.length > 30) cleanReply = cleanReply.substring(0, 30);
        
        // 显示弹窗
        var banner = document.getElementById('notifyBanner');
        if (banner) {
            document.getElementById('n-name').innerText = app._ceName(role);
            document.getElementById('n-msg').innerText = cleanReply;
            var now = new Date();
            var timeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
            document.getElementById('n-time').innerText = timeStr;
            banner.classList.add('show');
            setTimeout(function() { banner.classList.remove('show'); }, 4000);
        }
        
        // 记录今天已弹过
        role.lastGreetDate = app._ceLocalDayKey();
        
        // 将这条消息存入聊天记录（未读状态）
        if (!app.chats[role.id]) app.chats[role.id] = [];
        app.chats[role.id].push({
            type: 'ai',
            text: cleanReply,
            ts: Date.now(),
            isAutoGreet: true
        });
        
        // 更新最后一条消息显示
        role.lastMsg = cleanReply;
        role.lastTime = app.getHoursMinute(new Date());
        
        app.saveAll();
        app.updateMailboxBadge();
        
        // 如果当前在 Pocket 聊天列表页，刷新列表
        if (app.currentView === 'pocket') {
            app.renderPocketChatList();
        }
    }).catch(function(e) {
        console.warn('生成问候消息失败', e);
    }).then(function() {
        if (app._greetingLocks) delete app._greetingLocks[greetingLockKey];
    });
},

requestNotificationPermission: function() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
},
init() {
    // 测试辅助：URL 参数一次性写入 localStorage；参数不存在则不改任何值。支持 pk_feat_hist_water / pk_cache_force / pk_hist_test / pk_hist_reset
    try {
        var _qp = new URLSearchParams(location.search || '');
        ['pk_feat_hist_water', 'pk_cache_force'].forEach(function(_k) {
            if (_qp.has(_k)) localStorage.setItem(_k, _qp.get(_k));
        });
        // 测试水位：=1 记录写入时间戳（2 小时内有效，过期自动回落正式水位）；写 0/-1 等关闭值时清掉时间戳
        if (_qp.has('pk_hist_test')) {
            var _testVal = _qp.get('pk_hist_test');
            localStorage.setItem('pk_hist_test', _testVal);
            if (_testVal === '1') localStorage.setItem('pk_hist_test_at', String(Date.now()));
            else localStorage.removeItem('pk_hist_test_at');
        }
        // 一次性重置：pk_hist_reset=all 或 =角色id；同一目标只生效一次，不重复触发（不动聊天原文）
        if (_qp.has('pk_hist_reset')) {
            var _resetTarget = _qp.get('pk_hist_reset') || 'all';
            var _resetMark = 'pk_hist_reset_done';
            var _done = '';
            try { _done = localStorage.getItem(_resetMark) || ''; } catch (e) {}
            if (_done !== _resetTarget) {
                try { app._histResetHistory(_resetTarget); } catch (e) {}
                try { localStorage.setItem(_resetMark, _resetTarget); } catch (e) {}
            }
        }
    } catch (e) {}
    var savedTheme = localStorage.getItem('pk_theme'); if (savedTheme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    // 启动初始化逐步容错：任一步抛错不阻断后续，尤其保证 initSplash 一定执行、开场动画能淡出
    try { app.applyBackgrounds(); } catch (e) { console.warn('init applyBackgrounds', e); }
    try { app.applyMeBg(); } catch (e) { console.warn('init applyMeBg', e); }
    try { var _fi = $('file-input'); if (_fi) _fi.onchange = app.handleFileChange.bind(app); } catch (e) { console.warn('init file-input', e); }
    try { app.checkDailyLog(); } catch (e) { console.warn('init checkDailyLog', e); }
    try { app.updateHomeUI(); } catch (e) { console.warn('init updateHomeUI', e); }
    try { app.homeLayoutInit(); } catch (e) { console.warn('init homeLayoutInit', e); }
    try { app.initSplash(); } catch (e) { console.warn('init initSplash', e); }
    try { app.checkPendingLetter(); } catch (e) { console.warn('init checkPendingLetter', e); }
    try { app.updateMailboxBadge(); } catch (e) { console.warn('init updateMailboxBadge', e); }
    // 聊天记录从旧位置迁移/加载到大仓库（异步，不阻塞界面）
    setTimeout(function() { app._migrateChats(); }, 300);
    // 一次性迁移：把瞬息里的文章卡片搬到剧本
    try { app._migrateArticleCards(); } catch (e) { console.warn('init migrateArticleCards', e); }
    try { app._migrateTracesChats(); } catch (e) { console.warn('init migrateTracesChats', e); }

    var _closeLetterBtn = document.getElementById('closeLetterBtn');
    if (_closeLetterBtn) _closeLetterBtn.onclick = function() { document.getElementById('fullOverlay').classList.remove('active'); app.updateMailboxBadge(); };
    setInterval(function() { if (app.currentView === 'home') { var clock = $('home-clock'); if (clock) clock.innerText = app.getClockStr(); } }, 30000);

// 启动主动问候定时器
try { app.startAutoGreetTimer(); } catch (e) { console.warn('init startAutoGreetTimer', e); }
// 后台加载音乐曲库，保证聊天里随时能发起一起听歌
try { if (app.musicEnsureLoaded) app.musicEnsureLoaded(); } catch (e) { console.warn('init musicEnsureLoaded', e); }
try { app.checkDailyLifeEvents(); } catch (e) { console.warn('init checkDailyLifeEvents', e); } // 每日生活事件检查
try { app.checkMomentsAutoPost(); } catch (e) { console.warn('init checkMomentsAutoPost', e); } // 朋友圈：冷却到期后判断是否发帖
// 请求通知权限
try { app.requestNotificationPermission(); } catch (e) { console.warn('init requestNotificationPermission', e); }
    // 修复键盘弹起时页面挤压问题（visualViewport 方案，最可靠）
    // 键盘弹起时：顶部导航固定不动，底部输入框随键盘上移，中间消息列表滚动
    var chatView = document.getElementById('chat-detail-view');
    var chatMessages = document.getElementById('chat-detail-messages');
    var keyboardOffset = 0;
    var lastVvHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;

    function applyKeyboardOffset() {
        if (!chatView) return;
        // 键盘弹起时给聊天页底部留出键盘高度，使输入框浮在键盘上方
        chatView.style.paddingBottom = keyboardOffset + 'px';
        // 让消息列表滚动到底部，保证最新消息可见
        if (chatMessages) {
            requestAnimationFrame(function() {
                chatMessages.scrollTop = chatMessages.scrollHeight;
            });
        }
    }

    function handleKeyboardScroll() {
        var activeEl = document.activeElement;
        var isChatInput = activeEl && activeEl.id === 'chat-detail-input';
        var isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.contentEditable === 'true');
        if (!isInput) {
            // 非输入状态，清除键盘偏移
            keyboardOffset = 0;
            applyKeyboardOffset();
            return;
        }
        // 延迟一帧，等待键盘弹起完成
        setTimeout(function() {
            if (isChatInput && window.visualViewport) {
                // 聊天输入框：底部输入框随键盘上移
                var vv = window.visualViewport;
                var diff = (window.innerHeight - vv.height) - vv.offsetTop;
                if (diff > 0) {
                    keyboardOffset = diff;
                } else {
                    keyboardOffset = 0;
                }
                applyKeyboardOffset();
            } else {
                // 其他输入框：仅滚动到可见位置，不挤压页面
                keyboardOffset = 0;
                applyKeyboardOffset();
                if (activeEl.scrollIntoView) {
                    activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }
        }, 120);
    }

    // 监听焦点事件
    document.addEventListener('focusin', function(e) {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === 'true')) {
            handleKeyboardScroll();
        }
    });

    // 监听失焦事件，键盘收起时恢复
    document.addEventListener('focusout', function(e) {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === 'true')) {
            setTimeout(function() {
                keyboardOffset = 0;
                applyKeyboardOffset();
            }, 120);
        }
    });

    // visualViewport 监听（移动端键盘弹起最可靠）
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', function() {
            var vv = window.visualViewport;
            var activeEl = document.activeElement;
            var isChatInput = activeEl && activeEl.id === 'chat-detail-input';
            if (isChatInput) {
                var diff = (window.innerHeight - vv.height) - vv.offsetTop;
                keyboardOffset = diff > 0 ? diff : 0;
                applyKeyboardOffset();
            } else {
                keyboardOffset = 0;
                applyKeyboardOffset();
            }
            lastVvHeight = vv.height;
        });
        window.visualViewport.addEventListener('scroll', function() {
            var vv = window.visualViewport;
            var activeEl = document.activeElement;
            var isChatInput = activeEl && activeEl.id === 'chat-detail-input';
            if (isChatInput) {
                var diff = (window.innerHeight - vv.height) - vv.offsetTop;
                keyboardOffset = diff > 0 ? diff : 0;
                applyKeyboardOffset();
            }
        });
    }

    // 兼容不支持 visualViewport 的浏览器（resize 兜底）
    var originalHeight = window.innerHeight;
    window.addEventListener('resize', function() {
        var newHeight = window.innerHeight;
        var activeEl = document.activeElement;
        var isChatInput = activeEl && activeEl.id === 'chat-detail-input';
        if (isChatInput && newHeight < originalHeight) {
            handleKeyboardScroll();
        } else if (newHeight >= originalHeight) {
            keyboardOffset = 0;
            applyKeyboardOffset();
        }
        originalHeight = newHeight;
    });
// 绑定标签输入事件（冷感风 UI）
var tagInput = document.getElementById('tag-input');
var tagAddBtn = document.getElementById('tag-add-btn');
if (tagInput) {
    tagInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            app.addTag();
        }
    });
}
if (tagAddBtn) {
    tagAddBtn.addEventListener('click', function() {
        app.addTag();
    });
}
  
}
};

document.addEventListener('DOMContentLoaded', function() {
    var talkBtn = document.getElementById('talk-btn');
    if (talkBtn) {
        talkBtn.addEventListener('mousedown', function(e) { app.startRecording(e); });
        talkBtn.addEventListener('touchstart', function(e) { app.startRecording(e); }, { passive: false });
    }
    var chatInput = document.getElementById('chat-detail-input');
    if (chatInput) {
        chatInput.addEventListener('input', function() { app.updateRightActionIcon(); });
        app.updateRightActionIcon();
    }
    window.addEventListener('mousemove', function(e) { app.moveRecording(e); });
    window.addEventListener('touchmove', function(e) { app.moveRecording(e); }, { passive: false });
    window.addEventListener('mouseup', function(e) { app.endRecording(e); });
    window.addEventListener('touchend', function(e) { app.endRecording(e); });

    // 全局点击：点击 + 弹窗面板外任意处关闭面板；点击面板内按钮执行功能后关闭面板
    document.addEventListener('click', function(e) {
        var panel = document.getElementById('pocket-plus-panel');
        if (!panel) return;
        var panelOpen = panel.style.display !== 'none' && panel.style.display !== '';
        if (!panelOpen) return;

        // 点击 + 按钮本身：由 togglePlusPanel 处理开关，跳过
        var plusBtn = document.getElementById('plus-toggle-btn');
        if (plusBtn && plusBtn.contains(e.target)) return;

        if (panel.contains(e.target)) {
            // 点击面板内部：若点的是按钮（带 onclick），功能已执行，关闭面板；点空白处保持打开
            var clickable = e.target.closest ? e.target.closest('[onclick]') : null;
            if (clickable) {
                panel.style.display = 'none';
            }
            return;
        }

        // 点击面板外任意处：关闭面板
        panel.style.display = 'none';
    });
});

// 独立于业务初始化的开场页兜底：任何数据库或迁移异常都不能把用户困在启动页。
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(function() {
        var splash = document.getElementById('js-splash-screen');
        if (splash) { splash.classList.add('fade-out'); splash.style.pointerEvents = 'none'; }
    }, 4500);
});

window.addEventListener('DOMContentLoaded', function() {
    Promise.resolve(app.runCharacterEngineMigration()).then(function(result) {
        if (result && result.failed) console.warn('Character Engine 第一刀未完成，继续使用旧数据系统。');
        app.init();
    }).catch(function(e) {
        console.error('Character Engine 迁移异常，仍继续初始化：', e);
        try { app.init(); } catch (e2) { console.error('init 异常：', e2); }
    });
});


(function initCapsuleStatus() {
    try {
        var cap = document.getElementById('chat-capsule'), st = document.getElementById('chat-reply-status');
        if (!cap || !st) return;
        var t = document.getElementById('reply-status-text');
        if (t && t.innerText) window._replyStatusDefault = t.innerText;
        function sync() { if (!cap.classList.contains('is-space')) cap.classList.toggle('is-status', st.style.opacity === '1'); }
        new MutationObserver(sync).observe(st, { attributes: true, attributeFilter: ['style'] });
        sync();
    } catch (e) {}
})();

/* 顶部头像手势：长按下拉=活动栏；横向拖动=私密空间 */
(function initAvatarSpaceGestures() {
    var avatar=document.getElementById('chat-header-avatar'), capsule=document.getElementById('chat-capsule');
    var title=document.getElementById('chat-detail-title'), screen=document.getElementById('private-space-screen');
    var panel=document.getElementById('avatar-activity-panel'), blurLayer=document.getElementById('avatar-gesture-blur');
    if(!avatar||!capsule||!title||!screen||!panel||!blurLayer)return;
    var backButton=document.getElementById('private-space-back');
    var startX=0,startY=0,lastX=0,lastY=0,pointerId=null,baseAvatarX=0,baseCapsuleWidth=0;
    var direction='',longPressed=false,moved=false,spaceOpen=false,animationLock=false,longPressTimer=null,panelTriggered=false;
    var originTitle=title.textContent||'角色名称';
    function roleTitle(){var r=(typeof app!=='undefined'&&app.roles)?app.roles.find(function(x){return x.id===app.activeRoleId;}):null;return r&&app._ceName?(app._ceName(r)||originTitle):originTitle;}
    function setTitleForMode(){title.textContent=spaceOpen?'私密空间':roleTitle();}
    function setBlur(n){n=Math.max(0,Math.min(1,n));blurLayer.style.setProperty('--gesture-blur',(n*9).toFixed(2)+'px');blurLayer.style.setProperty('--gesture-tint',(n*.045).toFixed(3));blurLayer.classList.toggle('is-active',n>.01);}
    function closePanel(){panel.classList.remove('is-open');panel.setAttribute('aria-hidden','true');setBlur(0);window.setTimeout(function(){if(!panel.classList.contains('is-open'))panel.style.display='none';},230);}
    function openPanel(){if(spaceOpen)return;panel.style.display='block';panel.setAttribute('aria-hidden','false');requestAnimationFrame(function(){panel.classList.add('is-open');});setBlur(0);panelTriggered=true;try{app.renderActivityPanel();}catch(e){}}
    function resetGesture(){capsule.classList.remove('is-dragging','is-gesture-active');avatar.style.transform='';title.style.opacity='';capsule.style.width='';setBlur(0);}
    function enterSpace(){if(spaceOpen||animationLock)return;animationLock=true;spaceOpen=true;closePanel();capsule.classList.remove('is-status','is-dragging','is-returning','is-gesture-active');capsule.classList.add('is-space');setTitleForMode();title.style.opacity='0';screen.classList.remove('is-leaving');screen.style.display='flex';screen.setAttribute('aria-hidden','false');requestAnimationFrame(function(){screen.classList.add('is-visible');requestAnimationFrame(function(){title.style.opacity='1';});});setBlur(0);window.setTimeout(function(){animationLock=false;},470);}
    function leaveSpace(){if(!spaceOpen||animationLock)return;animationLock=true;spaceOpen=false;capsule.classList.add('is-returning');screen.classList.remove('is-visible');screen.classList.add('is-leaving');setTitleForMode();title.style.opacity='1';window.setTimeout(function(){screen.classList.remove('is-leaving');screen.style.display='none';screen.setAttribute('aria-hidden','true');capsule.classList.remove('is-space','is-returning','is-dragging','is-gesture-active');var st=document.getElementById('chat-reply-status');if(st&&st.style.opacity==='1')capsule.classList.add('is-status');animationLock=false;},350);}
    function onDown(e){if(animationLock||(e.pointerType==='mouse'&&e.button!==0))return;pointerId=e.pointerId;startX=lastX=e.clientX;startY=lastY=e.clientY;var ar=avatar.getBoundingClientRect();baseAvatarX=ar.left;baseCapsuleWidth=capsule.getBoundingClientRect().width;direction='';longPressed=false;moved=false;panelTriggered=false;try{avatar.setPointerCapture(pointerId);}catch(_){try{capsule.setPointerCapture(pointerId);}catch(__){}}
        longPressTimer=window.setTimeout(function(){if(pointerId!==null&&!moved){longPressed=true;avatar.style.transition='transform .18s ease';avatar.style.transform='scale(1.08)';capsule.classList.add('is-gesture-active');}},380);
    }
    function onMove(e){if(pointerId===null||e.pointerId!==pointerId)return;lastX=e.clientX;lastY=e.clientY;var dx=lastX-startX,dy=lastY-startY;
        if(Math.abs(dx)>8||Math.abs(dy)>8)moved=true;
        if(!direction&&(Math.abs(dx)>10||Math.abs(dy)>10)){if(Math.abs(dx)>Math.abs(dy)*1.12)direction='x';else if(dy>0&&longPressed)direction='down';else if(Math.abs(dy)>Math.abs(dx))direction='y';}
        if(direction==='x'){
            e.preventDefault();if(longPressTimer){clearTimeout(longPressTimer);longPressTimer=null;}capsule.classList.add('is-dragging','is-gesture-active');
            var maxTravel=Math.max(1,baseCapsuleWidth-avatar.offsetWidth-18),progress=Math.max(0,Math.min(1,Math.abs(dx)/maxTravel));
            if(spaceOpen){avatar.style.transform='translate3d('+dx+'px,0,0) scale('+(1+.055*progress)+')';title.textContent=roleTitle();title.style.opacity=String(progress);setBlur((1-progress)*.72);}
            else{avatar.style.transform='translate3d('+Math.max(0,Math.min(maxTravel,dx))+'px,0,0) scale('+(1+.055*progress)+')';title.style.opacity=String(1-progress);setBlur(progress*.82);}
        }else if(direction==='down'&&longPressed&&!spaceOpen){e.preventDefault();capsule.classList.add('is-gesture-active');var p=Math.min(1,Math.max(0,dy)/100);avatar.style.transform='translate3d(0,'+Math.min(12,dy*.10)+'px,0) scale('+(1+.08*p)+')';if(panel.classList.contains('is-open'))setBlur(0);else setBlur(p*.72);if(dy>34&&!panelTriggered)openPanel();}
    }
    function onUp(e){if(pointerId===null||e.pointerId!==pointerId)return;if(longPressTimer){clearTimeout(longPressTimer);longPressTimer=null;}var dx=lastX-startX,dy=lastY-startY,wasLong=longPressed,dir=direction;pointerId=null;
        if(dir==='x'){var threshold=Math.max(54,baseCapsuleWidth*.28),success=spaceOpen?dx < -threshold:dx>threshold;resetGesture();if(success){if(spaceOpen)leaveSpace();else enterSpace();}else setTitleForMode();return;}
        if(dir==='down'&&wasLong&&!spaceOpen){resetGesture();if(dy>28)openPanel();return;}
        resetGesture();
        // 顶部导航栏头像：短按（无拖动、非长按）打开该角色的生理指标页（Pocket/瞬息共享）
        if(!moved&&!wasLong&&!panelTriggered){ if(!spaceOpen){ try{ app.openVitals(); }catch(_){ try{ app.openRoleSettings(); }catch(__){} } } }
    }
    if(backButton)backButton.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();leaveSpace();});
    avatar.addEventListener('pointerdown',onDown);avatar.addEventListener('pointermove',onMove,{passive:false});avatar.addEventListener('pointerup',onUp);avatar.addEventListener('pointercancel',function(){if(longPressTimer)clearTimeout(longPressTimer);pointerId=null;resetGesture();});
    avatar.addEventListener('contextmenu',function(e){e.preventDefault();});
    avatar.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();}});
    document.addEventListener('pointerdown',function(e){if(panel.classList.contains('is-open')&&!panel.contains(e.target)&&e.target!==avatar)closePanel();});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(spaceOpen)leaveSpace();else closePanel();}});
    var titleObserver=new MutationObserver(function(){if(!spaceOpen&&!capsule.classList.contains('is-dragging'))originTitle=title.textContent||originTitle;});titleObserver.observe(title,{childList:true,characterData:true,subtree:true});
})();
