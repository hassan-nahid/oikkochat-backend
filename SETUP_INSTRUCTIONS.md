# Installation & Setup Instructions

## 🚀 Quick Start

### Step 1: Install Socket.IO
Run this command in your backend directory:
```bash
npm install socket.io@^4.8.1
```

### Step 2: Verify Dependencies
All other dependencies should already be in your `package.json`:
- ✅ express
- ✅ mongoose
- ✅ cloudinary
- ✅ multer
- ✅ jsonwebtoken
- ✅ socket.io (just installed)

### Step 3: Run the Server
```bash
npm run dev
```

You should see:
```
✅ Connected to DB
✅ Socket.IO initialized
Server is listening to port 5000
```

## 📁 New Files Created

### Models & Interfaces
- `/src/app/modules/message/message.interface.ts` - Message types
- `/src/app/modules/message/message.model.ts` - Message schema
- `/src/app/modules/conversation/conversation.interface.ts` - Conversation types
- `/src/app/modules/conversation/conversation.model.ts` - Conversation schema

### Services & Controllers
- `/src/app/modules/message/message.service.ts` - Message business logic
- `/src/app/modules/message/message.controller.ts` - HTTP endpoints
- `/src/app/modules/message/message.validation.ts` - Zod schemas
- `/src/app/modules/message/message.routes.ts` - API routes

### Socket.IO
- `/src/app/socket/socket.ts` - Socket.IO handlers and events

### Documentation
- `/CHAT_SYSTEM_README.md` - Complete chat system documentation
- `/SOCKET_CLIENT_EXAMPLE.ts` - Client-side integration examples

## 📝 Files Modified

1. **server.ts** - Integrated Socket.IO with HTTP server
2. **app/routers/index.ts** - Added message routes
3. **user.interface.ts** - Added `Gender` enum and `allowFriendRequests` field
4. **user.model.ts** - Added `gender` and `allowFriendRequests` to schema
5. **user.services.ts** - Added friend management methods
6. **user.controller.ts** - Added friend management controllers
7. **user.validation.ts** - Added validation schemas
8. **user.routes.ts** - Added friend management routes
9. **package.json** - Added socket.io dependency

## ✅ Testing Checklist

### 1. Test HTTP Endpoints
```bash
# Register a user
POST http://localhost:5000/api/v1/user/register
Body: {
  "name": "John Doe",
  "username": "johndoe",
  "email": "john@example.com",
  "password": "password123"
}

# Send friend request
POST http://localhost:5000/api/v1/user/friend-request/send
Headers: { "Authorization": "Bearer <token>" }
Body: { "receiverId": "<user_id>" }

# Send text message
POST http://localhost:5000/api/v1/messages/send
Headers: { "Authorization": "Bearer <token>" }
Body: {
  "receiverId": "<user_id>",
  "content": "Hello!"
}

# Get conversations
GET http://localhost:5000/api/v1/messages/conversations
Headers: { "Authorization": "Bearer <token>" }

# Get messages with a user
GET http://localhost:5000/api/v1/messages/<other_user_id>
Headers: { "Authorization": "Bearer <token>" }
```

### 2. Test File Upload
```bash
POST http://localhost:5000/api/v1/messages/send-file
Headers: { "Authorization": "Bearer <token>" }
Body (form-data):
  - receiverId: <user_id>
  - messageType: IMAGE
  - file: <select image file>
```

### 3. Test Socket.IO Connection
Use the provided `SOCKET_CLIENT_EXAMPLE.ts` or test with Postman/Socket.IO client

## 🔧 Environment Variables Required

Make sure your `.env` has:
```env
PORT=5000
DB_URL=mongodb://localhost:27017/chat-app
JWT_ACCESS_SECRET=your_secret_key
FRONTEND_URL=http://localhost:3000

# Cloudinary (for file uploads)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Other existing variables...
```

## 🎯 Features Summary

### Friend System ✅
- Send, accept, reject friend requests
- Remove friends
- Block/unblock users
- Report users
- Privacy: Disable friend requests
- Search users
- View profiles with relationship status

### Chat System ✅
- Real-time messaging via Socket.IO
- Text messages
- File sharing (images, videos, files, audio)
- Message status: Sent → Delivered → Read
- Online/offline status
- Typing indicators
- Message history with pagination
- Unread count
- Delete messages
- Mark as read

### Security ✅
- JWT authentication for Socket.IO
- Only friends can message each other
- Blocked users cannot communicate
- Privacy settings respected
- File validation via Cloudinary

## 📊 Database Collections

After running, you'll have these collections:
- `users` - User accounts with friends, blocked users, etc.
- `messages` - All chat messages
- `conversations` - Chat sessions between 2 users

## 🐛 Troubleshooting

### "Cannot find module 'socket.io'"
Run: `npm install socket.io`

### Socket connection fails
- Check JWT token is valid
- Verify CORS settings in socket initialization
- Check frontend URL matches your client

### Files not uploading
- Verify Cloudinary credentials in `.env`
- Check file size limits
- Ensure multer middleware is applied

### Messages not delivering in real-time
- Verify both users are connected to Socket.IO
- Check users are friends
- Check neither user blocked the other

## 🚀 Next Steps

1. **Install socket.io**: `npm install socket.io`
2. **Start server**: `npm run dev`
3. **Test endpoints** using Postman/Thunder Client
4. **Integrate frontend** using Socket.IO client
5. **Test real-time features**

## 📖 Documentation

- Full API documentation: `CHAT_SYSTEM_README.md`
- Client integration examples: `SOCKET_CLIENT_EXAMPLE.ts`

## 💡 Tips

- Use the client example file for frontend integration
- Monitor console logs for socket connections
- Check MongoDB for message persistence
- Use Postman for testing HTTP endpoints
- Use Socket.IO client tester for real-time events

---

**All systems ready! Just run `npm install socket.io` and `npm run dev`** 🎉
