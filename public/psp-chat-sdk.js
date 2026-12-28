/**
 * PSP External Chat Browser SDK (v2.0.0)
 *
 * Kiến trúc bảo mật 2 lớp (Server-to-Server + Ticket-scoped Browser Token):
 * - Backend đối tác giữ X-API-Key + HmacSecret, gọi S2S POST /api/v1/external/tickets
 *   (hoặc POST /api/v1/external/tickets/{ticketId}/chat-tokens) để nhận { ticketId, chatToken (15 phút) }.
 * - Trình duyệt tuyệt đối KHÔNG giữ API Key hay HMAC Secret; chỉ khởi tạo SDK bằng
 *   { ticketId, chatToken, onRefreshToken }.
 * - Hỗ trợ: Upload file trong phiên chat, Gửi tin (Reply & ClientMessageId),
 *   Đánh dấu Đã xem, xác nhận Ticket đã giải quyết hoặc yêu cầu mở lại, và SSE Realtime + afterId Resync.
 *
 * Ví dụ nhúng nhanh trên trình duyệt:
 * -----------------------------------------------------------------------------
 * <script src="/sdk/psp-chat-sdk.js"></script>
 * <script>
 *   const chat = PSPChat.init({
 *     baseUrl: '/api/v1/external',
 *     ticketId: TICKET_ID_FROM_BACKEND,
 *     chatToken: CHAT_TOKEN_15_MIN,
 *     onRefreshToken: async (ticketId) => {
 *       const res = await fetch('/your-backend/psp/tickets/' + ticketId + '/refresh-token', { method: 'POST' });
 *       const data = await res.json();
 *       return data.chatToken;
 *     }
 *   });
 *
 *   const history = await chat.getMessages({ limit: 30 });
 *   const sub = chat.subscribe({
 *     onMessage: (msg) => {
 *       console.log('Tin mới:', msg);
 *       if (msg.sender && msg.sender.type === 'Staff') chat.markAsRead(msg.id);
 *     },
 *     onRead: (receipt) => console.log('Đã xem:', receipt),
 *     onStatusChanged: (evt) => console.log('Trạng thái:', evt.currentStatus),
 *     onReopenRequestUpdated: (evt) => console.log('Reopen:', evt)
 *   });
 *
 *   // Gửi tin nhắn kèm file (tối đa 5 file / 15MB mỗi file / tổng 30MB):
 *   // const uploaded = await chat.uploadFile(fileInput.files[0]);
 *   // await chat.sendMessage({ content: 'Đính kèm ảnh lỗi', attachmentIds: [uploaded.attachmentId] });
 *   // Nếu sendMessage lỗi mạng, gọi lại cùng nội dung trên cùng SDK instance sẽ dùng lại clientMessageId.
 *   // Chỉ khi Resolved: chọn một trong hai thao tác
 *   // await chat.confirmResolved();
 *   // await chat.requestReopen('Cần kiểm tra thêm');
 * </script>
 * -----------------------------------------------------------------------------
 */
(function (global, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else {
    global.PSPChat = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createHttpError(status, payload, fallbackMessage) {
    var err = new Error(
      (payload && (payload.message || payload.code)) || fallbackMessage || 'HTTP ' + status
    );
    err.status = status;
    err.code = payload && payload.code ? payload.code : 'HTTP_' + status;
    err.payload = payload;
    return err;
  }

  function PSPChatClient(options) {
    if (!options || !options.ticketId || !options.chatToken) {
      throw new Error('PSPChat: ticketId và chatToken ngắn hạn là bắt buộc.');
    }
    this.baseUrl = String(options.baseUrl || '/api/v1/external').replace(/\/+$/, '');
    this.ticketId = String(options.ticketId).trim();
    this.chatToken = String(options.chatToken).trim();
    this.onRefreshToken = typeof options.onRefreshToken === 'function' ? options.onRefreshToken : null;
    this._refreshPromise = null;
    this._retryableMessage = null;
  }

  PSPChatClient.prototype._refreshChatToken = async function () {
    if (!this.onRefreshToken) {
      throw createHttpError(401, { code: 'REFRESH_CALLBACK_NOT_CONFIGURED' }, 'Chat token hết hạn.');
    }
    if (!this._refreshPromise) {
      var self = this;
      this._refreshPromise = Promise.resolve()
        .then(function () {
          return self.onRefreshToken(self.ticketId);
        })
        .then(function (newToken) {
          var resolved = typeof newToken === 'string' ? newToken : newToken && newToken.chatToken;
          if (!resolved) {
            throw createHttpError(401, { code: 'REFRESH_TOKEN_EMPTY' }, 'Không lấy được chatToken mới.');
          }
          self.chatToken = String(resolved).trim();
          return self.chatToken;
        })
        .finally(function () {
          self._refreshPromise = null;
        });
    }
    return this._refreshPromise;
  };

  PSPChatClient.prototype._request = async function (path, init, isRetryAfterRefresh) {
    var opts = Object.assign({ headers: {} }, init || {});
    var headers = Object.assign({}, opts.headers || {}, {
      Authorization: 'Bearer ' + this.chatToken,
    });
    opts.headers = headers;

    var res = await fetch(this._url(path), opts);
    if (res.status === 401 && !isRetryAfterRefresh && this.onRefreshToken) {
      await this._refreshChatToken();
      return this._request(path, init, true);
    }

    var text = await res.text();
    var json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (_e) {
      json = { message: text };
    }

    if (!res.ok) {
      throw createHttpError(res.status, json, res.statusText);
    }

    return json && json.data !== undefined ? json.data : json;
  };

  PSPChatClient.prototype._url = function (path) {
    if (this.baseUrl !== '/api/psp-chat') return this.baseUrl + path;
    var parts = path.split('?');
    var query = new URLSearchParams(parts[1]);
    query.set('ticket', this.ticketId);
    query.set('action', parts[0].split('/').pop());
    return this.baseUrl + '?' + query.toString();
  };

  PSPChatClient.prototype.getMessages = async function (params) {
    var query = new URLSearchParams();
    if (params && params.afterId) query.set('afterId', params.afterId);
    if (params && params.beforeId) query.set('beforeId', params.beforeId);
    if (params && params.limit) query.set('limit', String(params.limit));
    var qs = query.toString();
    return this._request(
      '/tickets/' + encodeURIComponent(this.ticketId) + '/messages' + (qs ? '?' + qs : ''),
      { method: 'GET', cache: 'no-store', signal: params && params.signal }
    );
  };

  PSPChatClient.prototype.uploadFile = async function (file) {
    var form = new FormData();
    form.append('file', file);
    return this._request(
      '/tickets/' + encodeURIComponent(this.ticketId) + '/uploads',
      {
        method: 'POST',
        body: form,
      }
    );
  };

  PSPChatClient.prototype.sendMessage = async function (input) {
    var messageInput = input || {};
    var fingerprint = JSON.stringify({
      content: messageInput.content || '',
      attachmentIds: messageInput.attachmentIds || [],
      replyToId: messageInput.replyToId || null,
    });
    var clientMessageId = messageInput.clientMessageId;
    if (!clientMessageId) {
      clientMessageId = this._retryableMessage && this._retryableMessage.fingerprint === fingerprint
        ? this._retryableMessage.clientMessageId
        : (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : 'cli-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
    }
    var payload = Object.assign({}, messageInput, { clientMessageId: clientMessageId });
    try {
      var result = await this._request(
        '/tickets/' + encodeURIComponent(this.ticketId) + '/messages',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (this._retryableMessage && this._retryableMessage.clientMessageId === clientMessageId) {
        this._retryableMessage = null;
      }
      return result;
    } catch (err) {
      if (!messageInput.clientMessageId) this._retryableMessage = { fingerprint: fingerprint, clientMessageId: clientMessageId };
      if (err && typeof err === 'object') err.clientMessageId = clientMessageId;
      throw err;
    }
  };

  PSPChatClient.prototype.markAsRead = async function (lastReadMessageId) {
    return this._request(
      '/tickets/' + encodeURIComponent(this.ticketId) + '/read',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lastReadMessageId: lastReadMessageId }),
      }
    );
  };

  PSPChatClient.prototype.requestReopen = async function (reason) {
    return this._request(
      '/tickets/' + encodeURIComponent(this.ticketId) + '/reopen-requests',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason }),
      }
    );
  };

  PSPChatClient.prototype.confirmResolved = async function (note) {
    return this._request(
      '/tickets/' + encodeURIComponent(this.ticketId) + '/confirm',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: note || null }),
      }
    );
  };

  /**
   * Lắng nghe SSE Realtime bằng fetch() stream (truyền Authorization Bearer chatToken),
   * tự động gọi onRefreshToken khi 401, tự reconnect theo backoff và bù tin qua ?afterId=.
   */
  PSPChatClient.prototype.subscribe = function (handlers) {
    var self = this;
    var cb = handlers || {};
    var stopped = false;
    var abortController = null;
    var retryTimer = null;
    var retryAttempt = 0;
    var lastSeenMessageId = cb.initialLastMessageId || null;

    function dispatchEvent(eventName, rawData) {
      var data = rawData;
      try {
        data = rawData ? JSON.parse(rawData) : null;
      } catch (_e) {
        // Keep raw string
      }

      if (eventName === 'message.created' && data) {
        if (data.id) lastSeenMessageId = data.id;
        if (cb.onMessage) cb.onMessage(data);
      } else if (eventName === 'ticket.read' && data) {
        if (cb.onRead) cb.onRead(data);
      } else if (eventName === 'ticket.status_changed' && data) {
        if (cb.onStatusChanged) cb.onStatusChanged(data);
      } else if (eventName === 'ticket.reopen_request_updated' && data) {
        if (cb.onReopenRequestUpdated) cb.onReopenRequestUpdated(data);
      } else if (eventName === 'connected') {
        if (cb.onConnected) cb.onConnected(data);
      }
    }

    async function resyncMissedMessages() {
      if (!lastSeenMessageId) return;
      try {
        var missed = await self.getMessages({ afterId: lastSeenMessageId });
        if (missed && Array.isArray(missed.items)) {
          missed.items.forEach(function (m) {
            if (m && m.id) lastSeenMessageId = m.id;
            if (cb.onMessage) cb.onMessage(m);
          });
        }
        if (missed && missed.readState && cb.onRead) {
          cb.onRead({
            ticketId: self.ticketId,
            readerSide: 'Staff',
            lastReadConversationId: missed.readState.lastReadByStaffMessageId,
            lastReadAtUtc: missed.readState.staffLastReadAtUtc,
          });
        }
      } catch (err) {
        if (cb.onError) cb.onError(err);
      }
    }

    async function runStream(isReconnect) {
      if (stopped) return;
      try {
        abortController = new AbortController();
        var res = await fetch(
          self._url('/tickets/' + encodeURIComponent(self.ticketId) + '/stream'),
          {
            method: 'GET',
            headers: {
              Authorization: 'Bearer ' + self.chatToken,
              Accept: 'text/event-stream',
            },
            signal: abortController.signal,
          }
        );

        if (res.status === 401 && self.onRefreshToken) {
          await self._refreshChatToken();
          if (!stopped) return runStream(isReconnect);
          return;
        }

        if (!res.ok || !res.body) {
          throw createHttpError(res.status, null, 'SSE stream failed');
        }

        retryAttempt = 0;
        if (isReconnect) {
          await resyncMissedMessages();
        }

        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buffer = '';
        var connected = false;

        while (!stopped) {
          var chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });

          var parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() || '';

          for (var i = 0; i < parts.length; i++) {
            var block = parts[i];
            // PSP_BE acknowledges the stream with a comment. The mock sends a connected event.
            if (block === ': connected') {
              if (!connected && cb.onConnected) cb.onConnected({ ticketId: self.ticketId });
              connected = true;
              continue;
            }
            if (!block || block.indexOf(':') === 0) continue;
            var lines = block.split(/\r?\n/);
            var eventName = 'message';
            var dataLines = [];
            for (var j = 0; j < lines.length; j++) {
              var line = lines[j];
              if (line.indexOf('event:') === 0) {
                eventName = line.slice(6).trim();
              } else if (line.indexOf('data:') === 0) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length > 0) {
              if (eventName === 'connected') {
                if (connected) continue;
                connected = true;
              }
              dispatchEvent(eventName, dataLines.join('\n'));
            }
          }
        }
      } catch (err) {
        if (stopped || (err && err.name === 'AbortError')) return;
        if (cb.onError) cb.onError(err);
      }

      if (!stopped) {
        var delays = [1000, 2000, 5000, 10000, 30000];
        var delay = delays[Math.min(retryAttempt, delays.length - 1)];
        retryAttempt += 1;
        retryTimer = setTimeout(function () {
          runStream(true);
        }, delay);
      }
    }

    runStream(false);

    return {
      updateLastMessageId: function (id) {
        if (id) lastSeenMessageId = id;
      },
      unsubscribe: function () {
        stopped = true;
        if (retryTimer) clearTimeout(retryTimer);
        if (abortController) abortController.abort();
      },
    };
  };

  return {
    init: function (options) {
      return new PSPChatClient(options);
    },
    PSPChatClient: PSPChatClient,
  };
});
