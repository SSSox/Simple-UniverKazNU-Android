/* «Свернуть» under a long open block rides the window's bottom edge while the block's end is below the screen and stands
   in its own place once that end shows. The riding is CSS (position:sticky, univer-style.js); this module only tells the
   two states apart and measures the row, so a riding button ends before the assistant's column and its fade spans the
   card, and after a collapse it brings the block's card back into view when its heading has scrolled away above. */
(function () {
    'use strict';
    if (window.__univerDockV1) return;
    // Open disclosures that close a long block. The block is the element right before the button.
    var OPEN = 'button.univer-app-overview-more[aria-expanded="true"],button.univer-app-news-toggle[aria-expanded="true"],' +
        'button.univer-app-task-more[aria-expanded="true"],button.univer-scr-more[aria-expanded="true"]';
    // The card a collapse returns to: its heading is on top.
    var HOLDER = '.univer-app-overview,tr.news,.univer-app-task';
    var MARK = 'data-univer-docked';
    // Updates keep running this long after a tap, so the state follows the owner's open and close motion.
    var FOLLOW = 600;
    // Space kept between a riding button and the assistant's column, and the least width it keeps for its word.
    var GAP = 12, MIN = 120;
    var frame = 0, until = 0;

    function marked() { return Array.prototype.slice.call(document.querySelectorAll('[' + MARK + ']')); }
    // Riding: drawn above the place it would stand in, so the block's end lies below the button's top.
    function rides(button) {
        var block = button.previousElementSibling;
        if (!block || !button.getClientRects().length) return false;
        return block.getBoundingClientRect().bottom > button.getBoundingClientRect().top + 1;
    }
    // The assistant's round button (with the round «Наверх» above it) keeps the window's right column; a riding button
    // fills the row up to it. Its fade spans the whole card, so the card's edges are measured too.
    function fit(button) {
        var parent = button.parentElement, holder = button.closest(HOLDER) || parent;
        var box = parent.getBoundingClientRect(), style = getComputedStyle(parent), card = holder.getBoundingClientRect();
        var left = box.left + (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.paddingLeft) || 0);
        var right = box.right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0);
        var chat = document.getElementById('kc-launch'), room = 0, near = null;
        if (chat && !chat.classList.contains('is-hidden')) near = chat.getBoundingClientRect();
        // No assistant: the round «Наверх» keeps the corner instead, while it shows.
        if (!near || !(near.width > 0)) { var top = document.getElementById('univer-app-top'), arrow = top && top.shadowRoot && top.shadowRoot.querySelector('button.on'); near = arrow ? arrow.getBoundingClientRect() : null; }
        if (near && near.width > 0 && near.left < right) room = Math.ceil(right - near.left + GAP);
        return {room:Math.min(room, Math.max(0, right - left - MIN)), left:Math.max(0, Math.round(left - card.left)), right:Math.max(0, Math.round(card.right - right))};
    }
    var VARS = ['room', 'left', 'right'];
    // A block that grows or shrinks by itself (an article's pictures loading, a list filling in) moves the button too.
    var sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { schedule(false); }) : null, watched = new WeakSet();
    // The mark is a data attribute, so the adapter's observer (style/class/hidden…) never wakes for it; the sizes are
    // style properties, written inside the adapter's quiet.
    function update() {
        var on = document.documentElement.classList.contains('univer-mobile');
        var open = on ? Array.prototype.slice.call(document.querySelectorAll(OPEN)) : [];
        marked().forEach(function (button) { if (open.indexOf(button) < 0) button.removeAttribute(MARK); });
        open.forEach(function (button) { var block = button.previousElementSibling; if (sizes && block && !watched.has(block)) { watched.add(block); sizes.observe(block); } });
        // All reads first, then all writes: one layout per frame however many buttons are open.
        var states = open.map(function (button) { var riding = rides(button); return {riding:riding, fit:riding ? fit(button) : null}; });
        var write = function () {
            open.forEach(function (button, i) {
                var state = states[i], value = state.riding ? 'true' : 'false';
                if (state.fit) VARS.forEach(function (name) {
                    var px = state.fit[name] + 'px';
                    if (button.style.getPropertyValue('--univer-dock-' + name) !== px) button.style.setProperty('--univer-dock-' + name, px);
                });
                if (button.getAttribute(MARK) !== value) button.setAttribute(MARK, value);
            });
        };
        var mobile = window.__univerMobileV1;
        if (mobile && mobile.quiet) mobile.quiet(write); else write();
    }
    function tick() {
        frame = 0;
        if (!document.defaultView) return; // The window was closed under a pending frame.
        update();
        if (Date.now() < until) frame = requestAnimationFrame(tick);
    }
    function schedule(follow) {
        if (follow) until = Math.max(until, Date.now() + FOLLOW);
        if (!frame) frame = requestAnimationFrame(tick);
    }
    // The sticky page header covers the top of the window; the card's heading goes just under it.
    function headerBottom() {
        var header = document.querySelector('#l1 .header');
        var box = header && header.getBoundingClientRect();
        return box && box.height > 0 ? Math.max(0, box.bottom) : 0;
    }
    // A collapse pressed while the card's heading is above the window brings the card back, heading first. It runs
    // after the owner's own handler (a news article scrolls its row to the top by itself) and corrects that.
    function returnTo(button) {
        var holder = button.closest(HOLDER) || button.previousElementSibling;
        if (!holder) return;
        setTimeout(function () {
            if (!document.defaultView || !holder.isConnected) return;
            var top = holder.getBoundingClientRect().top, room = headerBottom() + 8;
            if (top >= room) return;
            var y = window.scrollY || window.pageYOffset || 0;
            window.scrollTo({top:Math.max(0, y + top - room), behavior:'instant'});
        }, 0);
    }
    function pressed(event) {
        var button = event.target && event.target.closest ? event.target.closest('button') : null;
        if (!button) return;
        if (button.matches(OPEN) && document.documentElement.classList.contains('univer-mobile')) returnTo(button);
        schedule(true);
    }

    window.addEventListener('scroll', function () { schedule(false); }, {passive:true});
    window.addEventListener('resize', function () { schedule(true); });
    window.addEventListener('click', pressed, true);
    window.__univerDockV1 = Object.freeze({refresh:update, OPEN:OPEN});
})();
