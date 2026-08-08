/**
 * Secure direct messaging module.
 *
 * Privacy model (enforced by Postgres RLS, not by this file):
 *   - A message row is readable only by its sender and its recipient.
 *   - Sending goes through the `send_private_message` RPC, so the server
 *     decides who the sender is. The browser cannot forge identity.
 *   - This UI is a convenience layer. Even if someone edits this JavaScript in
 *     devtools, the database still refuses to hand over other people's messages.
 *
 * If the SQL in supabase/setup/06_SECURE_MESSAGING.sql has not been applied yet,
 * every RPC call degrades to a plain REST query so the page still works.
 */

export function createMessaging(ctx) {
  const {
    repository, state, esc, attr, initials, formatDateTime, formatTime,
    pageHeader, button, badge, empty, toast, openModal, closeModal, setPage,
    isHR, list, nowIso
  } = ctx

  const view = {
    threads: [],
    contacts: [],
    activeThreadId: null,
    activeMessages: [],
    search: '',
    filter: 'all',
    sending: false,
    pollTimer: null,
    rpcAvailable: true,
    rpcProblem: null
  }

  /**
   * Distinguishes "the SQL was never run" from every other kind of failure.
   * The previous version treated any error as a missing function, which
   * produced a confidently wrong banner telling people to run SQL they had
   * already run.
   */
  function classifyRpcError(error) {
    const message = String(error?.message || '')
    const code = String(error?.details?.code || error?.code || '')
    const status = Number(error?.status || 0)

    if (/PGRST202|PGRST203/i.test(code + message) || /Could not find the function/i.test(message)) {
      const wrongSchema = /schema cache/i.test(message) && /public\./i.test(message)
      return {
        kind: 'missing',
        canFallBack: true,
        title: wrongSchema ? 'Requests are hitting the wrong schema' : 'Messaging SQL not applied yet',
        detail: wrongSchema
          ? `Supabase is looking for these functions in the "public" schema instead of "workforce". Add "workforce" under Supabase → Settings → API → Exposed schemas, then reload.\n\n${message}`
          : `Run supabase/setup/06_SECURE_MESSAGING.sql in the Supabase SQL editor.\n\n${message}`
      }
    }
    if (status === 401 || status === 403 || /JWT|not authorized|permission denied|42501/i.test(code + message)) {
      return {
        kind: 'permission',
        canFallBack: true,
        title: 'Permission refused by the database',
        detail: `Your login reached Supabase but was not allowed to run this function. If you just applied the SQL, sign out and back in so a fresh token is issued.\n\n${message}`
      }
    }
    if (status === 404) {
      return {
        kind: 'missing', canFallBack: true,
        title: 'Function not found (HTTP 404)',
        detail: `The endpoint does not exist. Re-run 06_SECURE_MESSAGING.sql — its last line reloads the PostgREST schema cache.\n\n${message}`
      }
    }
    if (!status || /Failed to fetch|NetworkError|load failed/i.test(message)) {
      return {
        kind: 'network', canFallBack: true,
        title: 'Could not reach Supabase',
        detail: `The request never completed. Check your connection, then reload.\n\n${message}`
      }
    }
    return {
      kind: 'error', canFallBack: true,
      title: `Messaging request failed (HTTP ${status || '?'})`,
      detail: message || 'No error text was returned.'
    }
  }

  function missingRpc(error) {
    return classifyRpcError(error).canFallBack
  }

  async function rpc(name, payload = {}) {
    return repository.rpc(name, payload)
  }

  // ---------------------------------------------------------------------------
  // Data loading (RPC first, REST fallback)
  // ---------------------------------------------------------------------------

  async function loadContacts() {
    try {
      const rows = await rpc('list_message_contacts')
      if (Array.isArray(rows)) { view.rpcProblem = null; return rows }
    } catch (error) {
      console.warn('list_message_contacts failed', error)
      view.rpcProblem = classifyRpcError(error)
      view.rpcAvailable = false
    }
    // Fallback: whatever the employees RLS policy allows this user to see.
    const employees = await list('employees')
    return employees
      .filter(row => row.id !== state.user.id)
      .map(row => ({
        id: row.id,
        employee_code: row.employee_id,
        full_name: row.full_name,
        profile_photo_url: row.profile_photo_url,
        designation_title: row.designation_name || 'Employee',
        department_name: row.department_name || 'Unassigned',
        role_code: row.role_code || 'employee',
        role_name: row.role_name || 'Employee',
        contact_group: 'Team'
      }))
  }

  async function loadThreads() {
    try {
      const rows = await rpc('my_message_threads')
      if (Array.isArray(rows)) return rows
    } catch (error) {
      console.warn('my_message_threads failed', error)
      view.rpcProblem = view.rpcProblem || classifyRpcError(error)
      view.rpcAvailable = false
    }
    // Fallback: group the raw rows client-side.
    const rows = await list('private_messages')
    const mine = rows.filter(row =>
      row.sender_employee_id === state.user.id || row.recipient_employee_id === state.user.id
    )
    const groups = new Map()
    for (const row of mine) {
      const key = row.thread_id || row.id
      const outgoing = row.sender_employee_id === state.user.id
      const entry = groups.get(key) || {
        thread_id: key,
        counterpart_id: outgoing ? row.recipient_employee_id : row.sender_employee_id,
        counterpart_name: outgoing ? row.recipient_name : row.sender_name,
        subject: row.subject,
        last_message: row.message,
        last_message_at: row.created_at,
        last_sender_id: row.sender_employee_id,
        total_messages: 0,
        unread_count: 0
      }
      entry.total_messages += 1
      if (!outgoing && !row.is_read) entry.unread_count += 1
      if (String(row.created_at) > String(entry.last_message_at)) {
        entry.last_message = row.message
        entry.last_message_at = row.created_at
        entry.last_sender_id = row.sender_employee_id
        entry.subject = row.subject
        entry.counterpart_id = outgoing ? row.recipient_employee_id : row.sender_employee_id
        entry.counterpart_name = outgoing ? row.recipient_name : row.sender_name
      }
      groups.set(key, entry)
    }
    return [...groups.values()].sort((a, b) =>
      String(b.last_message_at).localeCompare(String(a.last_message_at))
    )
  }

  async function loadThreadMessages(threadId) {
    const rows = await list('private_messages')
    return rows
      .filter(row => (row.thread_id || row.id) === threadId)
      .filter(row => row.sender_employee_id === state.user.id || row.recipient_employee_id === state.user.id)
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
  }

  async function unreadCount() {
    try {
      const value = await rpc('my_unread_message_count')
      if (typeof value === 'number') return value
      if (Array.isArray(value) && typeof value[0] === 'number') return value[0]
    } catch { /* fall through */ }
    try {
      const rows = await list('private_messages')
      return rows.filter(row => row.recipient_employee_id === state.user.id && !row.is_read).length
    } catch { return 0 }
  }

  // ---------------------------------------------------------------------------
  // Sending
  // ---------------------------------------------------------------------------

  async function sendMessage({ recipientId, subject, message, parentId = null, priority = 'normal' }) {
    try {
      return await rpc('send_private_message', {
        p_recipient_employee_id: recipientId,
        p_subject: subject,
        p_message: message,
        p_parent_message_id: parentId,
        p_priority: priority
      })
    } catch (error) {
      if (!missingRpc(error)) throw error
      // Fallback direct insert. Works only if RLS already allows this user to
      // insert; otherwise the database correctly rejects it.
      const recipient = view.contacts.find(item => item.id === recipientId)
      return repository.create('private_messages', {
        sender_employee_id: state.user.id,
        sender_name: state.user.full_name,
        recipient_employee_id: recipientId,
        recipient_name: recipient?.full_name || '',
        subject,
        message,
        is_read: false,
        created_at: nowIso()
      })
    }
  }

  async function markThreadRead(threadId) {
    try {
      await rpc('mark_thread_read', { p_thread_id: threadId })
      return
    } catch (error) {
      if (!missingRpc(error)) console.warn('mark_thread_read failed', error)
    }
    const unread = view.activeMessages.filter(
      row => row.recipient_employee_id === state.user.id && !row.is_read
    )
    for (const row of unread) {
      try { await repository.update('private_messages', row.id, { is_read: true, read_at: nowIso() }) }
      catch { /* ignore individual failures */ }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function avatarFor(name, photo) {
    if (photo) return `<div class="msg-avatar"><img src="${attr(photo)}" alt="${attr(name)}" /></div>`
    return `<div class="msg-avatar">${esc(initials(name || 'Employee'))}</div>`
  }

  function relativeTime(value) {
    if (!value) return ''
    const then = new Date(value).getTime()
    if (Number.isNaN(then)) return ''
    const diff = Date.now() - then
    const minutes = Math.round(diff / 60000)
    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes}m ago`
    const hrs = Math.round(minutes / 60)
    if (hrs < 24) return `${hrs}h ago`
    const days = Math.round(hrs / 24)
    if (days < 7) return `${days}d ago`
    return formatDateTime(value).split(' · ')[0]
  }

  function groupBadge(group) {
    const map = { Admin: 'danger', HR: 'primary', Manager: 'warning', Team: 'neutral' }
    return `<span class="badge ${map[group] || 'neutral'}">${esc(group || 'Team')}</span>`
  }

  function filteredThreads() {
    const query = view.search.trim().toLowerCase()
    return view.threads.filter(thread => {
      if (view.filter === 'unread' && !Number(thread.unread_count)) return false
      if (view.filter === 'sent' && thread.last_sender_id !== state.user.id) return false
      if (!query) return true
      return [thread.counterpart_name, thread.subject, thread.last_message]
        .some(field => String(field || '').toLowerCase().includes(query))
    })
  }

  function threadListHtml() {
    const rows = filteredThreads()
    if (!rows.length) {
      return `<div class="msg-empty">
        <p><strong>No conversations yet.</strong></p>
        <p>Start one with the <em>New message</em> button. Only you and the person you write to will ever see it.</p>
      </div>`
    }
    return rows.map(thread => {
      const unread = Number(thread.unread_count || 0)
      const active = thread.thread_id === view.activeThreadId
      const outgoing = thread.last_sender_id === state.user.id
      return `<button class="msg-thread ${active ? 'active' : ''} ${unread ? 'unread' : ''}" data-thread="${attr(thread.thread_id)}">
        ${avatarFor(thread.counterpart_name)}
        <div class="msg-thread-body">
          <div class="msg-thread-top">
            <strong>${esc(thread.counterpart_name || 'Employee')}</strong>
            <span class="msg-thread-time">${esc(relativeTime(thread.last_message_at))}</span>
          </div>
          <div class="msg-thread-subject">${esc(thread.subject || '(no subject)')}</div>
          <div class="msg-thread-preview">${outgoing ? '<span class="msg-you">You:</span> ' : ''}${esc(String(thread.last_message || '').slice(0, 70))}</div>
        </div>
        ${unread ? `<span class="msg-unread-dot">${unread}</span>` : ''}
      </button>`
    }).join('')
  }

  function threadPaneHtml() {
    if (!view.activeThreadId) {
      return `<div class="msg-placeholder">
        <div class="msg-placeholder-icon">✉</div>
        <h3>Select a conversation</h3>
        <p>Messages here are private between two people. Row level security in the database enforces it — not the browser.</p>
      </div>`
    }
    const messages = view.activeMessages
    const thread = view.threads.find(item => item.thread_id === view.activeThreadId)
    const counterpart = thread?.counterpart_name || 'Employee'
    const contact = view.contacts.find(item => item.id === thread?.counterpart_id)

    const bubbles = messages.map(row => {
      const outgoing = row.sender_employee_id === state.user.id
      return `<div class="msg-bubble-row ${outgoing ? 'out' : 'in'}">
        ${!outgoing ? avatarFor(row.sender_name) : ''}
        <div class="msg-bubble ${outgoing ? 'out' : 'in'}">
          ${row.priority && row.priority !== 'normal' ? `<div class="msg-priority">${esc(String(row.priority).toUpperCase())}</div>` : ''}
          <div class="msg-text">${esc(row.message)}</div>
          <div class="msg-meta">
            <span>${esc(formatTime(row.created_at))}</span>
            ${outgoing ? `<span class="msg-receipt">${row.is_read ? '✓✓ Read' : '✓ Sent'}</span>` : ''}
          </div>
        </div>
      </div>`
    }).join('')

    return `
      <div class="msg-thread-header">
        ${avatarFor(counterpart, contact?.profile_photo_url)}
        <div class="msg-thread-header-body">
          <strong>${esc(counterpart)}</strong>
          <span>${esc(contact ? `${contact.designation_title} · ${contact.department_name}` : (thread?.subject || ''))}</span>
        </div>
        <div class="msg-thread-header-actions">
          ${contact ? groupBadge(contact.contact_group) : ''}
          <button class="icon-button" data-action="msg-archive" title="Archive this conversation for me">🗑</button>
          <button class="icon-button msg-back" data-action="msg-back" title="Back to list">←</button>
        </div>
      </div>
      <div class="msg-scroll" id="msg-scroll">
        <div class="msg-subject-chip">${esc(thread?.subject || '')}</div>
        ${bubbles || empty('No messages in this conversation.')}
      </div>
      <form class="msg-composer" id="msg-reply-form">
        <textarea class="textarea" id="msg-reply-text" rows="2" placeholder="Write a reply and press Enter to send..."></textarea>
        <button class="button" type="submit" id="msg-reply-send">Send</button>
      </form>`
  }

  function quickChipsHtml() {
    const admins = view.contacts.filter(item => item.contact_group === 'Admin')
    const hr = view.contacts.filter(item => item.contact_group === 'HR')
    const managers = view.contacts.filter(item => item.contact_group === 'Manager')
    const chips = []
    if (admins.length) chips.push(`<button class="msg-chip" data-quick="Admin">⚑ Message Admin</button>`)
    if (hr.length) chips.push(`<button class="msg-chip" data-quick="HR">◈ Message HR</button>`)
    if (managers.length) chips.push(`<button class="msg-chip" data-quick="Manager">♟ Message Manager</button>`)
    if (!chips.length) return ''
    return `<div class="msg-chips">${chips.join('')}</div>`
  }

  function render() {
    const totalUnread = view.threads.reduce((sum, item) => sum + Number(item.unread_count || 0), 0)
    setPage(`
      ${pageHeader(
        'Messages',
        'Private one-to-one messages. Only the sender and the recipient can read a conversation.',
        `${button('Refresh', 'msg-refresh', 'secondary')}${button('New message', 'msg-new')}`
      )}
      ${!view.rpcAvailable ? `<div class="card card-pad" style="margin-bottom:14px"><div class="error-box">
        <strong>${esc(view.rpcProblem?.title || 'Messaging is running in fallback mode')}</strong>
        <p style="margin:8px 0 0;white-space:pre-wrap;font-size:12.5px;line-height:1.6">${esc(view.rpcProblem?.detail || 'The database helper functions could not be reached.')}</p>
        <p style="margin:10px 0 0;font-size:12.5px">Messages still send and arrive. Threaded replies, the full contact directory and unread counts need these functions.</p>
        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${button('Try again','msg-retry-rpc','secondary small')}${button('Open System Check','msg-open-diagnostics','secondary small')}</div>
      </div></div>` : ''}
      ${quickChipsHtml()}
      <section class="card msg-shell ${view.activeThreadId ? 'thread-open' : ''}">
        <aside class="msg-sidebar">
          <div class="msg-search">
            <input class="input" id="msg-search" placeholder="Search conversations..." value="${attr(view.search)}" autocomplete="off" />
          </div>
          <div class="msg-tabs">
            ${[['all', `All (${view.threads.length})`], ['unread', `Unread (${totalUnread})`], ['sent', 'Sent']]
              .map(([key, label]) => `<button class="msg-tab ${view.filter === key ? 'active' : ''}" data-filter="${key}">${esc(label)}</button>`).join('')}
          </div>
          <div class="msg-thread-list" id="msg-thread-list">${threadListHtml()}</div>
        </aside>
        <div class="msg-pane" id="msg-pane">${threadPaneHtml()}</div>
      </section>`)
    bind()
    scrollThreadToBottom()
  }

  function scrollThreadToBottom() {
    const scroller = document.querySelector('#msg-scroll')
    if (scroller) scroller.scrollTop = scroller.scrollHeight
  }

  // ---------------------------------------------------------------------------
  // Compose modal
  // ---------------------------------------------------------------------------

  function openCompose(presetGroup = null, presetRecipient = null) {
    if (!view.contacts.length) {
      toast('No contacts are available to message yet.', 'info')
      return
    }
    const grouped = view.contacts.reduce((acc, contact) => {
      const key = contact.contact_group || 'Team'
      acc[key] ||= []
      acc[key].push(contact)
      return acc
    }, {})
    const order = ['Admin', 'HR', 'Manager', 'Team']
    const preselect = presetRecipient
      || (presetGroup && grouped[presetGroup]?.[0]?.id)
      || ''

    const optionsHtml = order.filter(key => grouped[key]?.length).map(key => `
      <optgroup label="${esc(key)}">
        ${grouped[key].map(contact => `<option value="${attr(contact.id)}" ${contact.id === preselect ? 'selected' : ''}>${esc(contact.full_name)} — ${esc(contact.designation_title)}${contact.employee_code ? ` (${esc(contact.employee_code)})` : ''}</option>`).join('')}
      </optgroup>`).join('')

    openModal({
      title: 'New private message',
      description: 'Only the person you choose will be able to open this. It is not visible to their colleagues.',
      large: true,
      body: `
        <form id="msg-compose-form">
          <div class="form-grid">
            <div class="field span-2">
              <label for="msg-recipient">Send to *</label>
              <select class="select" id="msg-recipient" required>${optionsHtml}</select>
              <div class="form-help">Grouped by role so you can reach Admin or HR directly.</div>
            </div>
            <div class="field">
              <label for="msg-subject">Subject *</label>
              <input class="input" id="msg-subject" required maxlength="150" placeholder="Leave request query" />
            </div>
            <div class="field">
              <label for="msg-priority">Priority</label>
              <select class="select" id="msg-priority">
                <option value="normal" selected>Normal</option>
                <option value="low">Low</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div class="field span-2">
              <label for="msg-body">Message *</label>
              <textarea class="textarea" id="msg-body" rows="7" required maxlength="8000" placeholder="Write your message..."></textarea>
              <div class="form-help"><span id="msg-count">0</span> / 8000 characters</div>
            </div>
          </div>
          <div id="msg-compose-error"></div>
        </form>`,
      footer: `<button class="button secondary" data-close-modal>Cancel</button><button class="button" id="msg-compose-send">Send privately</button>`,
      onReady(root) {
        root.querySelectorAll('[data-close-modal]').forEach(node => node.addEventListener('click', closeModal))
        const body = root.querySelector('#msg-body')
        const counter = root.querySelector('#msg-count')
        body?.addEventListener('input', () => { counter.textContent = String(body.value.length) })
        setTimeout(() => root.querySelector('#msg-subject')?.focus(), 60)

        root.querySelector('#msg-compose-send')?.addEventListener('click', async () => {
          const form = root.querySelector('#msg-compose-form')
          if (!form.reportValidity()) return
          const sendButton = root.querySelector('#msg-compose-send')
          const errorBox = root.querySelector('#msg-compose-error')
          sendButton.disabled = true
          sendButton.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> Sending...'
          try {
            const created = await sendMessage({
              recipientId: root.querySelector('#msg-recipient').value,
              subject: root.querySelector('#msg-subject').value.trim(),
              message: body.value.trim(),
              priority: root.querySelector('#msg-priority').value
            })
            closeModal()
            toast('Message sent privately.', 'success')
            const row = Array.isArray(created) ? created[0] : created
            await refresh(row?.thread_id || row?.id || null)
          } catch (error) {
            console.error(error)
            errorBox.innerHTML = `<div class="error-box" style="margin-top:14px">${esc(error.message || 'Unable to send message')}</div>`
            sendButton.disabled = false
            sendButton.textContent = 'Send privately'
          }
        })
      }
    })
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  function bind() {
    document.querySelector('[data-action="msg-retry-rpc"]')?.addEventListener('click', async () => {
      view.rpcAvailable = true; view.rpcProblem = null
      await renderPage()
    })
    document.querySelector('[data-action="msg-open-diagnostics"]')?.addEventListener('click', () => { location.hash = '/diagnostics' })
    document.querySelector('[data-action="msg-new"]')?.addEventListener('click', () => openCompose())
    document.querySelector('[data-action="msg-refresh"]')?.addEventListener('click', () => refresh(view.activeThreadId))
    document.querySelectorAll('[data-quick]').forEach(node =>
      node.addEventListener('click', () => openCompose(node.dataset.quick))
    )

    const search = document.querySelector('#msg-search')
    search?.addEventListener('input', event => {
      view.search = event.target.value
      const listNode = document.querySelector('#msg-thread-list')
      if (listNode) { listNode.innerHTML = threadListHtml(); bindThreadButtons() }
    })

    document.querySelectorAll('[data-filter]').forEach(node =>
      node.addEventListener('click', () => { view.filter = node.dataset.filter; render() })
    )

    bindThreadButtons()

    document.querySelector('[data-action="msg-back"]')?.addEventListener('click', () => {
      view.activeThreadId = null
      view.activeMessages = []
      render()
    })

    document.querySelector('[data-action="msg-archive"]')?.addEventListener('click', async () => {
      if (!view.activeThreadId) return
      if (!confirm('Archive this conversation? It disappears from your list only. The other person keeps their copy.')) return
      try {
        await rpc('archive_thread', { p_thread_id: view.activeThreadId })
        toast('Conversation archived.', 'success')
        view.activeThreadId = null
        await refresh()
      } catch (error) {
        toast(missingRpc(error) ? 'Archiving needs the messaging SQL to be applied first.' : error.message, 'error')
      }
    })

    const replyForm = document.querySelector('#msg-reply-form')
    const replyText = document.querySelector('#msg-reply-text')
    replyText?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); replyForm?.requestSubmit() }
    })
    replyForm?.addEventListener('submit', async event => {
      event.preventDefault()
      const text = String(replyText?.value || '').trim()
      if (!text || view.sending) return
      const thread = view.threads.find(item => item.thread_id === view.activeThreadId)
      if (!thread) return
      const last = view.activeMessages[view.activeMessages.length - 1]
      view.sending = true
      const sendButton = document.querySelector('#msg-reply-send')
      if (sendButton) { sendButton.disabled = true; sendButton.textContent = 'Sending...' }
      try {
        await sendMessage({
          recipientId: thread.counterpart_id,
          subject: thread.subject?.startsWith('Re:') ? thread.subject : `Re: ${thread.subject || 'Message'}`,
          message: text,
          parentId: last?.id || null
        })
        replyText.value = ''
        await refresh(view.activeThreadId)
      } catch (error) {
        console.error(error)
        toast(error.message || 'Unable to send reply', 'error')
      } finally {
        view.sending = false
      }
    })
  }

  function bindThreadButtons() {
    document.querySelectorAll('[data-thread]').forEach(node =>
      node.addEventListener('click', () => openThread(node.dataset.thread))
    )
  }

  async function openThread(threadId) {
    view.activeThreadId = threadId
    const pane = document.querySelector('#msg-pane')
    if (pane) pane.innerHTML = `<div class="msg-placeholder"><div class="spinner"></div></div>`
    try {
      view.activeMessages = await loadThreadMessages(threadId)
      await markThreadRead(threadId)
      const thread = view.threads.find(item => item.thread_id === threadId)
      if (thread) thread.unread_count = 0
      render()
      ctx.onUnreadChange?.()
    } catch (error) {
      toast(error.message || 'Unable to open conversation', 'error')
    }
  }

  async function refresh(focusThreadId = null) {
    view.threads = await loadThreads()
    if (focusThreadId) {
      view.activeThreadId = focusThreadId
      view.activeMessages = await loadThreadMessages(focusThreadId)
      await markThreadRead(focusThreadId)
      const thread = view.threads.find(item => item.thread_id === focusThreadId)
      if (thread) thread.unread_count = 0
    } else if (view.activeThreadId) {
      view.activeMessages = await loadThreadMessages(view.activeThreadId)
    }
    render()
    ctx.onUnreadChange?.()
  }

  function startPolling() {
    stopPolling()
    view.pollTimer = setInterval(async () => {
      if (!document.querySelector('#msg-thread-list')) { stopPolling(); return }
      if (document.hidden || view.sending) return
      try {
        const fresh = await loadThreads()
        const changed = JSON.stringify(fresh.map(t => [t.thread_id, t.last_message_at, t.unread_count]))
          !== JSON.stringify(view.threads.map(t => [t.thread_id, t.last_message_at, t.unread_count]))
        if (!changed) return
        view.threads = fresh
        if (view.activeThreadId) view.activeMessages = await loadThreadMessages(view.activeThreadId)
        render()
        ctx.onUnreadChange?.()
      } catch { /* silent — polling must never break the page */ }
    }, 15000)
  }

  function stopPolling() {
    if (view.pollTimer) { clearInterval(view.pollTimer); view.pollTimer = null }
  }

  // ---------------------------------------------------------------------------
  // Entry point
  // ---------------------------------------------------------------------------

  async function renderPage() {
    stopPolling()
    view.activeThreadId = null
    view.activeMessages = []
    view.rpcAvailable = true
    const [contacts, threads] = await Promise.all([loadContacts(), loadThreads()])
    view.contacts = contacts
    view.threads = threads
    render()
    startPolling()

    // Deep link: #/messages?thread=<uuid> (used by notification links)
    const hash = location.hash
    const match = hash.match(/thread=([0-9a-f-]{36})/i)
    if (match) await openThread(match[1])
  }

  // Lets other pages (team directory, employee list) open the composer without
  // having visited /messages first.
  async function primeContacts() {
    if (view.contacts.length) return view.contacts
    view.contacts = await loadContacts()
    return view.contacts
  }

  return {
    renderPage,
    unreadCount,
    openCompose,
    primeContacts,
    stopPolling,
    isHR,
    get contactsLoaded() { return view.contacts.length > 0 }
  }
}
