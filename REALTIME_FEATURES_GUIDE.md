# Real-Time Features Guide

## 🔴 Online/Offline Status Tracking

### How It Works
- ✅ **Automatic**: When user connects via Socket.IO, `isOnline` is set to `true` in database
- ✅ **Real-time Updates**: All friends are notified when user comes online/offline
- ✅ **Last Seen**: Updated every time user connects or disconnects
- ✅ **Persistent**: Status is stored in MongoDB User model

### Database Fields
```typescript
{
  isOnline: boolean,     // true when socket connected
  lastSeen: Date         // updated on connect/disconnect
}
```

### Socket Events

#### Server → Client (Automatic)

**User Comes Online:**
```javascript
socket.on('user-online', ({ userId, timestamp }) => {
  console.log(`${userId} came online at ${timestamp}`);
  // Update UI to show green dot next to user
});
```

**User Goes Offline:**
```javascript
socket.on('user-offline', ({ userId, lastSeen }) => {
  console.log(`${userId} went offline. Last seen: ${lastSeen}`);
  // Update UI to show gray dot and last seen time
});
```

**Get Online Friends List (On Connect):**
```javascript
socket.on('online-friends-list', ({ onlineFriends }) => {
  console.log('Currently online friends:', onlineFriends);
  // Array of user IDs that are currently online
  // Update UI to show all online friends
});
```

#### Client → Server

**Check If Specific User Is Online:**
```javascript
socket.emit('check-user-online', { userId: 'USER_ID' });

socket.on('user-online-status', ({ userId, isOnline, timestamp }) => {
  console.log(`User ${userId} is ${isOnline ? 'online' : 'offline'}`);
});
```

### HTTP Endpoints

**Get Online Friends:**
```bash
GET /api/v1/user/online-friends
Authorization: Bearer <token>

Response:
{
  "success": true,
  "data": [
    {
      "_id": "user_id",
      "name": "John Doe",
      "username": "johndoe",
      "picture": "url",
      "isOnline": true,
      "lastSeen": "2025-11-11T10:30:00.000Z"
    }
  ]
}
```

**Get User Profile (includes online status):**
```bash
GET /api/v1/user/:userId
Authorization: Bearer <token>

Response:
{
  "success": true,
  "data": {
    "_id": "user_id",
    "name": "John Doe",
    "isOnline": true,
    "lastSeen": "2025-11-11T10:30:00.000Z",
    ...
  }
}
```

---

## ⌨️ Typing Indicators

### How It Works
- ✅ **Real-time**: When user types, receiver sees "User is typing..."
- ✅ **Auto-stop**: Automatically stops after 3 seconds of inactivity
- ✅ **Manual stop**: Can be stopped explicitly when user stops typing
- ✅ **Only to receiver**: Typing status is sent only to the specific user being messaged

### Socket Events

#### Client → Server

**Start Typing:**
```javascript
// Call this when user starts typing (e.g., onKeyDown in input field)
socket.emit('typing', { receiverId: 'USER_ID' });
```

**Stop Typing:**
```javascript
// Call this when user stops typing or sends message
socket.emit('stop-typing', { receiverId: 'USER_ID' });
```

#### Server → Client

**User Started Typing:**
```javascript
socket.on('user-typing', ({ userId, timestamp }) => {
  console.log(`${userId} is typing...`);
  // Show "User is typing..." indicator in UI
});
```

**User Stopped Typing:**
```javascript
socket.on('user-stop-typing', ({ userId, timestamp }) => {
  console.log(`${userId} stopped typing`);
  // Hide typing indicator
});
```

### React Example

```javascript
import { useState, useEffect, useRef } from 'react';

function ChatInput({ socket, receiverId }) {
  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef(null);

  const handleTyping = (e) => {
    setMessage(e.target.value);

    // Emit typing event
    if (!isTyping) {
      socket.emit('typing', { receiverId });
      setIsTyping(true);
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Stop typing after 1 second of inactivity
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('stop-typing', { receiverId });
      setIsTyping(false);
    }, 1000);
  };

  const handleSend = () => {
    socket.emit('send-message', { receiverId, content: message });
    socket.emit('stop-typing', { receiverId });
    setIsTyping(false);
    setMessage('');
  };

  return (
    <div>
      <input 
        value={message}
        onChange={handleTyping}
        onKeyPress={(e) => e.key === 'Enter' && handleSend()}
      />
      <button onClick={handleSend}>Send</button>
    </div>
  );
}

function ChatWindow({ socket, otherUserId }) {
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false);

  useEffect(() => {
    socket.on('user-typing', ({ userId }) => {
      if (userId === otherUserId) {
        setIsOtherUserTyping(true);
      }
    });

    socket.on('user-stop-typing', ({ userId }) => {
      if (userId === otherUserId) {
        setIsOtherUserTyping(false);
      }
    });

    return () => {
      socket.off('user-typing');
      socket.off('user-stop-typing');
    };
  }, [socket, otherUserId]);

  return (
    <div>
      {/* Messages */}
      {isOtherUserTyping && (
        <div className="typing-indicator">
          <span>User is typing</span>
          <span className="dots">...</span>
        </div>
      )}
    </div>
  );
}
```

### Vanilla JavaScript Example

```javascript
const messageInput = document.getElementById('message-input');
const typingIndicator = document.getElementById('typing-indicator');
let isTyping = false;
let typingTimeout;

// When user types
messageInput.addEventListener('input', (e) => {
  if (!isTyping) {
    socket.emit('typing', { receiverId: currentReceiverId });
    isTyping = true;
  }

  clearTimeout(typingTimeout);
  
  typingTimeout = setTimeout(() => {
    socket.emit('stop-typing', { receiverId: currentReceiverId });
    isTyping = false;
  }, 1000);
});

// Listen for other user typing
socket.on('user-typing', ({ userId }) => {
  if (userId === currentChatUser) {
    typingIndicator.style.display = 'block';
    typingIndicator.textContent = 'User is typing...';
  }
});

socket.on('user-stop-typing', ({ userId }) => {
  if (userId === currentChatUser) {
    typingIndicator.style.display = 'none';
  }
});
```

---

## 📊 Complete Socket Event Reference

### Connection Events

```javascript
// Connect to Socket.IO
const socket = io('http://localhost:5000', {
  auth: { token: jwtToken }
});

socket.on('connect', () => {
  console.log('Connected!');
});

socket.on('disconnect', () => {
  console.log('Disconnected');
});
```

### Status Events (Automatic)

| Event | Direction | Data | Description |
|-------|-----------|------|-------------|
| `user-online` | Server → Client | `{ userId, timestamp }` | Friend came online |
| `user-offline` | Server → Client | `{ userId, lastSeen }` | Friend went offline |
| `online-friends-list` | Server → Client | `{ onlineFriends: [...] }` | List of online friends on connect |
| `check-user-online` | Client → Server | `{ userId }` | Request online status |
| `user-online-status` | Server → Client | `{ userId, isOnline, timestamp }` | Response to check |

### Typing Events

| Event | Direction | Data | Description |
|-------|-----------|------|-------------|
| `typing` | Client → Server | `{ receiverId }` | Started typing |
| `stop-typing` | Client → Server | `{ receiverId }` | Stopped typing |
| `user-typing` | Server → Client | `{ userId, timestamp }` | Someone started typing |
| `user-stop-typing` | Server → Client | `{ userId, timestamp }` | Someone stopped typing |

### Message Events

| Event | Direction | Data | Description |
|-------|-----------|------|-------------|
| `send-message` | Client → Server | `{ receiverId, content }` | Send text message |
| `message-sent` | Server → Client | `Message` | Confirmation |
| `new-message` | Server → Client | `Message` | New message received |
| `message-delivered` | Client → Server | `{ messageId }` | Mark as delivered |
| `message-read` | Client → Server | `{ conversationId }` | Mark as read |
| `message-status-update` | Server → Client | `{ messageId, status }` | Status changed |
| `messages-read` | Server → Client | `{ conversationId, readBy, timestamp }` | Messages read |

---

## 🎨 UI/UX Best Practices

### Online Status Indicator

```html
<!-- Green dot for online -->
<div class="user-status">
  <img src="avatar.jpg" />
  <span class="status-dot online"></span>
</div>

<!-- Gray dot for offline with last seen -->
<div class="user-status">
  <img src="avatar.jpg" />
  <span class="status-dot offline"></span>
  <span class="last-seen">Last seen 5 mins ago</span>
</div>
```

```css
.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  position: absolute;
  bottom: 0;
  right: 0;
}

.status-dot.online {
  background: #00ff00;
  box-shadow: 0 0 5px #00ff00;
}

.status-dot.offline {
  background: #gray;
}
```

### Typing Indicator Animation

```html
<div class="typing-indicator">
  <span>User is typing</span>
  <div class="typing-dots">
    <span></span>
    <span></span>
    <span></span>
  </div>
</div>
```

```css
.typing-dots span {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #999;
  margin: 0 2px;
  animation: typing 1.4s infinite;
}

.typing-dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.typing-dots span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes typing {
  0%, 60%, 100% {
    transform: translateY(0);
    opacity: 0.7;
  }
  30% {
    transform: translateY(-10px);
    opacity: 1;
  }
}
```

### Last Seen Format

```javascript
function formatLastSeen(lastSeen) {
  const now = new Date();
  const lastSeenDate = new Date(lastSeen);
  const diff = Math.floor((now - lastSeenDate) / 1000); // seconds

  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} mins ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} days ago`;
  
  return lastSeenDate.toLocaleDateString();
}

// Usage
socket.on('user-offline', ({ userId, lastSeen }) => {
  const formatted = formatLastSeen(lastSeen);
  document.getElementById('last-seen').textContent = formatted;
});
```

---

## 🧪 Testing Checklist

### Online/Offline Status
- [ ] Open two browser tabs with different users
- [ ] Connect user A - verify user B sees "online" notification
- [ ] Disconnect user A - verify user B sees "offline" with last seen
- [ ] Refresh page - verify online status persists
- [ ] Check database - verify `isOnline` and `lastSeen` are updated

### Typing Indicators
- [ ] User A starts typing - verify user B sees "typing..." immediately
- [ ] User A stops typing - verify indicator disappears
- [ ] User A types but doesn't send for 3 seconds - verify auto-stop
- [ ] User A sends message - verify typing stops immediately
- [ ] Check typing works in both directions

### Integration
- [ ] Online friends list loads on connection
- [ ] Can check specific user's online status
- [ ] Typing indicator doesn't show for other conversations
- [ ] Everything works with multiple users simultaneously

---

## 🔧 Troubleshooting

### "User stays online even after disconnect"
- Check if Socket.IO disconnect event is firing
- Verify database update in disconnect handler
- Check for network issues preventing proper disconnection

### "Typing indicator doesn't disappear"
- Ensure `stop-typing` event is emitted
- Check 3-second auto-timeout is working
- Verify receiverId matches in both typing and stop-typing events

### "Online status not updating in real-time"
- Verify both users are connected to Socket.IO
- Check users are friends (only friends get status updates)
- Ensure frontend is listening to status events

### "Last seen shows wrong time"
- Check server timezone configuration
- Verify Date object is being created correctly
- Format dates on frontend based on user's timezone

---

## 💡 Performance Tips

1. **Debounce typing events**: Don't emit typing on every keystroke
2. **Batch status updates**: If many friends come online, batch the notifications
3. **Use Redis**: For production, store online users in Redis instead of in-memory Map
4. **Cleanup timeouts**: Always clear typing timeouts on unmount
5. **Limit polling**: Don't poll for online status - use Socket.IO events

---

**All features are production-ready!** 🚀
