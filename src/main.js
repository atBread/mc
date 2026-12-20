/* =========================================================
   Peak 下载页脚本
   1) 加载 Fluent UI Web Components + 深色主题令牌（CDN，失败不影响页面交互）
   2) 下拉组（下载选项 / 服务器状态）互斥展开
   3) 根据 ip span 的返回值同步在线状态胶囊
   4) 对话框（帮助 / 更新日志）：优先 Fluent dialog，组件不可用时用原生 <dialog> 兜底
   ========================================================= */
(function () {
  'use strict';

  var restoreDialogs = [];   /* Fluent 组件加载完成后，把兜底对话框里的正文迁回 */

  /* ---- 1) Fluent 组件与主题：动态导入，CDN 不可用时页面依然可交互 ---- */
  (async function loadFluent() {
    try {
      await import('https://unpkg.com/@fluentui/web-components@3.2.8/dist/web-components.min.js');
      var tokens = await import('https://esm.sh/@fluentui/tokens@1.0.0-alpha.25');
      // 把 Fluent 2 令牌写入 body 的 CSS 变量，供 fluent-button、顶栏与状态卡片使用
      if (globalThis.Fluent && tokens && tokens.webDarkTheme) {
        globalThis.Fluent.setTheme(tokens.webDarkTheme);
      }
      restoreDialogs.forEach(function (restore) { restore(); });
    } catch (err) {
      console.warn('[Peak] Fluent UI 组件加载失败，页面交互不受影响：', err);
    }
  })();

  function init() {
    var dock = document.getElementById('dock');
    if (!dock) return;

    /* ---- 2) 下拉组：下载选项 / 服务器状态，互斥展开 ---- */
    var groups = {
      download: {
        root: document.querySelector('.dock-group[data-group="download"]'),
        toggle: document.getElementById('downloadToggle'),
        panel: document.getElementById('downloadPanel')
      },
      status: {
        root: document.querySelector('.dock-group[data-group="status"]'),
        toggle: document.getElementById('statusToggle'),
        panel: document.getElementById('statusPanel')
      }
    };
    var current = null;

    function setOpen(name) {
      current = name || null;
      Object.keys(groups).forEach(function (key) {
        var g = groups[key];
        var open = key === current;
        g.root.classList.toggle('is-open', open);
        g.toggle.setAttribute('aria-expanded', String(open));
        g.panel.setAttribute('aria-hidden', String(!open));
        g.panel.inert = !open;
      });
    }
    setOpen(null);

    Object.keys(groups).forEach(function (key) {
      groups[key].toggle.addEventListener('click', function () {
        setOpen(current === key ? null : key);
      });
    });

    document.addEventListener('pointerdown', function (e) {
      if (current && !dock.contains(e.target)) setOpen(null);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && current) {
        var t = groups[current].toggle;
        setOpen(null);
        t.focus();
      }
    });

    /* ---- 3) 根据 ip span 的返回值同步在线状态胶囊 ---- */
    var panel = groups.status.panel;
    var ipSpan = panel.querySelector('span[ip]');
    var badgeText = panel.querySelector('.status-badge__text');
    var timedOut = false;

    function syncStatus() {
      var text = (ipSpan.textContent || '').trim();
      var state = 'loading';
      if (/^\d+\s*\/\s*\d+$/.test(text)) state = 'online';
      else if (text && text !== '检测中' && text !== '查询中') state = 'offline';
      else if (timedOut) state = 'offline';

      panel.dataset.status = state;
      badgeText.textContent = state === 'online' ? '在线' : state === 'offline' ? '离线' : '检测中';
    }

    new MutationObserver(syncStatus).observe(ipSpan, {
      childList: true, characterData: true, subtree: true
    });
    syncStatus();

    /* 查询脚本长时间没有返回时兜底 */
    setTimeout(function () { timedOut = true; syncStatus(); }, 8000);

    /* ---- 4) 对话框：优先 Fluent dialog，组件不可用时用原生 <dialog> 兜底 ---- */
    function wireDialog(btnId, dialogId, bodyId, closeId, title, closeText) {
      var btn = document.getElementById(btnId);
      var dialog = document.getElementById(dialogId);
      var content = document.getElementById(bodyId);
      var closeBtn = document.getElementById(closeId);
      var fallback = null;

      if (!btn || !dialog || !content || !closeBtn) return;

      function fluentReady() {
        return !!(customElements.get('fluent-dialog') && typeof dialog.show === 'function');
      }

      /* 兜底对话框复用同一份正文节点，不重复写内容 */
      function openFallback() {
        if (!fallback) {
          fallback = document.createElement('dialog');
          fallback.className = 'help-fallback';

          var wrap = document.createElement('div');
          wrap.className = 'help-fallback__body';

          var heading = document.createElement('h2');
          heading.className = 'help-fallback__title';
          heading.textContent = title;

          var close = document.createElement('button');
          close.type = 'button';
          close.className = 'help-fallback__close';
          close.textContent = closeText;
          close.addEventListener('click', function () { fallback.close(); });

          wrap.appendChild(heading);
          wrap.appendChild(content);
          wrap.appendChild(close);
          fallback.appendChild(wrap);
          document.body.appendChild(fallback);
        }

        if (typeof fallback.showModal === 'function') fallback.showModal();
        else fallback.setAttribute('open', '');
      }

      restoreDialogs.push(function () {
        if (!fallback) return;
        closeBtn.parentNode.insertBefore(content, closeBtn);
        fallback.remove();
        fallback = null;
      });

      btn.addEventListener('click', function () {
        if (fluentReady()) {
          closeBtn.setAttribute('autofocus', '');   /* 打开后焦点落在关闭按钮 */
          dialog.show();
        } else {
          openFallback();
        }
      });

      closeBtn.addEventListener('click', function () { dialog.hide(); });
    }

    wireDialog('helpToggle', 'helpDialog', 'helpBody', 'helpClose', '帮助', '知道了');
    wireDialog('changelogToggle', 'changelogDialog', 'changelogBody', 'changelogClose', '更新日志', '关闭');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
