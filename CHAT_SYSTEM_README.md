# Real-Time Chat System with Socket.IO

## Overview
A complete real-time chat system with friend management, file sharing via Cloudinary, and Socket.IO for instant messaging.

## Features Implemented

### 1. Friend Management
- ✅ Send/Accept/Reject friend requests
- ✅ Remove friends
- ✅ Block/Unblock users
- ✅ Report users
- ✅ Privacy setting: Disable friend requests
- ✅ Search users
- ✅ View user profiles with relationship status

### 2. Real-Time Chat (Socket.IO)
- ✅ One-to-one messaging between friends
- ✅ Real-time message delivery
- ✅ Online/Offline status
- ✅ Typing indicators
- ✅ Message status (Sent, Delivered, Read)
- ✅ Message read receipts
- ✅ Last seen timestamp

### 3. File Sharing
- ✅ Upload images, videos, audio, and files
- ✅ Cloudinary integration for file storage
- ✅ File type validation
- ✅ File metadata (name, size)

### 4. Message Features
- ✅ Get conversation list
- ✅ Get messages with pagination
- ✅ Mark messages as read
- ✅ Delete messages (for yourself)
- ✅ Unread message count
- ✅ Message history

## Installation

### 1. Install Dependencies
```bash
npm install socket.io
```

### 2. Environment Variables
Make sure your `.env` file includes:
```env
JWT_ACCESS_SECRET=your_secret_key
FRONTEND_URL=http://localhost:3000
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

### 3. Start Server
```bash
npm run dev
```

## API Endpoints

### User Management
```
POST   /api/v1/user/register                    - Register new user
GET    /api/v1/user/me                          - Get current user
GET    /api/v1/user/search?query=john           - Search users
GET    /api/v1/user/:userId                     - Get user profile
```

### Friend Management
```
POST   /api/v1/user/friend-request/send         - Send friend request
POST   /api/v1/user/friend-request/accept       - Accept friend request
POST   /api/v1/user/friend-request/reject       - Reject friend request
DELETE /api/v1/user/friend/remove               - Remove friend
POST   /api/v1/user/block                       - Block user
POST   /api/v1/user/unblock                     - Unblock user
POST   /api/v1/user/report                      - Report user
```

### Messages
```
POST   /api/v1/messages/send                    - Send text message
POST   /api/v1/messages/send-file               - Send file message
GET    /api/v1/messages/conversations           - Get all conversations
GET    /api/v1/messages/:otherUserId            - Get messages with user
POST   /api/v1/messages/mark-read               - Mark messages as read
DELETE /api/v1/messages/:messageId              - Delete message
```

## Socket.IO Events

### Client -> Server

#### Connection
```javascript
const socket = io('http://localhost:5000', {
  auth: {
    token: 'your_jwt_token'
  }
});
```

#### Send Message
```javascript
socket.emit('send-message', {
  receiverId: 'user_id',
  content: 'Hello!'
});
```

#### Typing Indicator
```javascript
socket.emit('typing', { receiverId: 'user_id' });
socket.emit('stop-typing', { receiverId: 'user_id' });
```

#### Message Status
```javascript
socket.emit('message-delivered', { messageId: 'message_id' });
socket.emit('message-read', { conversationId: 'conversation_id' });
```

### Server -> Client

#### New Message
```javascript
socket.on('new-message', (message) => {
  console.log('New message:', message);
});
```

#### Message Sent Confirmation
```javascript
socket.on('message-sent', (message) => {
  console.log('Message sent:', message);
});
```

#### User Status
```javascript
socket.on('user-online', ({ userId }) => {
  console.log('User online:', userId);
});

socket.on('user-offline', ({ userId, lastSeen }) => {
  console.log('User offline:', userId, lastSeen);
});
```

#### Typing Indicators
```javascript
socket.on('user-typing', ({ userId }) => {
  console.log('User typing:', userId);
});

socket.on('user-stop-typing', ({ userId }) => {
  console.log('User stopped typing:', userId);
});
```

#### Message Status Updates
```javascript
socket.on('message-status-update', ({ messageId, status }) => {
  console.log('Message status:', messageId, status);
});

socket.on('messages-read', ({ conversationId, readBy }) => {
  console.log('Messages read:', conversationId, readBy);
});
```

#### Errors
```javascript
socket.on('error', ({ message }) => {
  console.error('Error:', message);
});
```

## File Upload Example

### Using Postman/Thunder Client
```
POST /api/v1/messages/send-file
Headers:
  Authorization: Bearer <token>
Body (form-data):
  receiverId: <user_id>
  messageType: IMAGE | VIDEO | FILE | AUDIO
  file: <select file>
```

### Using Fetch API
```javascript
const formData = new FormData();
formData.append('receiverId', receiverId);
formData.append('messageType', 'IMAGE');
formData.append('file', fileInput.files[0]);

fetch('http://localhost:5000/api/v1/messages/send-file', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
})
.then(res => res.json())
.then(data => console.log(data));
```

## Database Models

### Message Schema
```typescript
{
  conversationId: ObjectId,
  sender: ObjectId,
  receiver: ObjectId,
  messageType: 'TEXT' | 'IMAGE' | 'VIDEO' | 'FILE' | 'AUDIO',
  content?: string,
  fileUrl?: string,
  fileName?: string,
  fileSize?: number,
  status: 'SENT' | 'DELIVERED' | 'READ',
  isDeleted: boolean,
  deletedBy: ObjectId[],
  readAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```

### Conversation Schema
```typescript
{
  participants: [ObjectId, ObjectId], // exactly 2
  lastMessage: ObjectId,
  lastMessageAt: Date,
  unreadCount: Map<userId, number>,
  isArchived: Map<userId, boolean>,
  createdAt: Date,
  updatedAt: Date
}
```

## Security Features
- ✅ JWT authentication for Socket.IO
- ✅ Can only message friends
- ✅ Cannot message blocked users
- ✅ Privacy settings respected
- ✅ File size limits via Cloudinary
- ✅ Message validation

## Performance Optimizations
- ✅ Message pagination (50 per page)
- ✅ Database indexes for fast queries
- ✅ Only populate necessary fields
- ✅ Efficient socket room management

## Error Handling
All endpoints return consistent error responses:
```json
{
  "success": false,
  "statusCode": 400,
  "message": "Error message",
  "data": null
}
```

## Testing

### Test Message Flow
1. Register two users
2. Send friend request from User A to User B
3. Accept friend request
4. Connect both users via Socket.IO
5. Send messages between users
6. Upload files
7. Check message status updates

### Test Socket Connection
```javascript
const io = require('socket.io-client');

const socket = io('http://localhost:5000', {
  auth: { token: 'your_token' }
});

socket.on('connect', () => {
  console.log('Connected!');
});

socket.on('connect_error', (err) => {
  console.error('Connection error:', err.message);
});
```

## Next Steps
- [ ] Add group chat functionality
- [ ] Add message reactions
- [ ] Add voice/video calling
- [ ] Add message forwarding
- [ ] Add message search
- [ ] Add media gallery view
- [ ] Add push notifications

## Troubleshooting

### Socket.IO not connecting
- Check JWT token is valid
- Verify CORS settings
- Check frontend URL in environment variables

### Files not uploading
- Verify Cloudinary credentials
- Check file size limits
- Ensure multer middleware is applied

### Messages not delivering
- Verify users are friends
- Check neither user is blocked
- Verify receiver is online (for real-time delivery)
