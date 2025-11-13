# Photo Upload Not Working After Deployment - Fix Guide

## Problem
Photos work on localhost but fail after deployment to production.

## Root Causes & Solutions

### 1. Missing Cloudinary Environment Variables (Most Common)

**Check if these are set in your deployment platform (Render/Vercel/etc.):**

```env
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

**How to verify:**
- Go to your deployment dashboard
- Check Environment Variables section
- Make sure ALL three Cloudinary variables are set

**Get your Cloudinary credentials:**
1. Go to https://cloudinary.com/console
2. Copy Cloud Name, API Key, and API Secret
3. Add them to your deployment platform's environment variables

---

### 2. File Size Limits on Deployment Platform

**Render/Railway/Other platforms have request body size limits**

#### Fix in your backend app.ts:

```typescript
// Increase payload limits for file uploads
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
```

---

### 3. Add File Size Validation in Multer Config

Update `backend/src/app/config/multer.config.ts`:

```typescript
import { CloudinaryStorage } from "multer-storage-cloudinary";
import { cloudinaryUpload } from "./cloudinary.config";
import multer from "multer";

const storage = new CloudinaryStorage({
    cloudinary: cloudinaryUpload,
    params: {
        public_id: (req, file) => {
            const fileName = file.originalname
            .toLowerCase()
            .replace(/\s+/g,"-")
            .replace(/\./g,"-")
            .replace(/[^a-z0-9\-\.]./g,"")
            const extension = file.originalname.split(".").pop()
            const uniqueFileName = Math.random().toString(36).substring(2) + "-" + Date.now() + "-" + fileName + "." + extension
            
            return uniqueFileName
        },
        // Add resource_type to handle all file types
        resource_type: 'auto',
        // Add folder organization
        folder: 'chat-uploads'
    }
})

export const multerUpload = multer({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        // Accept images and common file types
        const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|txt/;
        const extname = allowedTypes.test(file.originalname.toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (extname && mimetype) {
            cb(null, true);
        } else {
            cb(new Error('Only images and documents are allowed!'));
        }
    }
})
```

---

### 4. Better Error Handling in Message Service

Update `backend/src/app/modules/message/message.service.ts`:

```typescript
// In sendFileMessage function, add better logging
const sendFileMessage = async (
    senderId: string,
    receiverId: string,
    file: Express.Multer.File,
    messageType: MessageType
) => {
    try {
        // ... existing code ...
        
        // Better file URL extraction with logging
        const fileUrl = (file as any).path || (file as any).url;
        
        console.log('File upload info:', {
            originalName: file.originalname,
            size: file.size,
            mimetype: file.mimetype,
            cloudinaryUrl: fileUrl
        });
        
        if (!fileUrl) {
            console.error('File upload failed - no URL returned from Cloudinary');
            throw new AppError(httpStatus.INTERNAL_SERVER_ERROR, "File upload to Cloudinary failed")
        }
        
        // ... rest of the code ...
    } catch (error: any) {
        console.error('File message error:', error);
        throw error;
    }
}
```

---

### 5. Add Better Error Handling in Message Controller

Update `backend/src/app/modules/message/message.controller.ts`:

Add a specific controller for file upload that handles errors better:

```typescript
const sendFileMessage = catchAsync(async (req: Request, res: Response) => {
    if (!req.file) {
        throw new AppError(httpStatus.BAD_REQUEST, "No file uploaded");
    }

    const decodedToken = req.user as JwtPayload;
    const { receiverId, messageType } = req.body;

    console.log('File upload request:', {
        sender: decodedToken.userId,
        receiver: receiverId,
        fileSize: req.file.size,
        fileType: req.file.mimetype
    });

    const result = await MessageService.sendFileMessage(
        decodedToken.userId,
        receiverId,
        req.file,
        messageType
    );

    // Emit socket event
    const io = getIO();
    if (io) {
        const receiverSocketId = getOnlineUserSocketId(receiverId);
        if (receiverSocketId) {
            io.to(receiverSocketId).emit('newMessage', result);
        }
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "File message sent successfully",
        data: result
    });
});
```

---

### 6. Frontend Toast Notification for Upload Errors

Update `frontend/src/pages/Chat.tsx` to show better errors:

```typescript
} catch (error: any) {
    console.error('File upload error:', error);
    toast.error(error.response?.data?.message || 'Failed to upload file. Please try again.');
    dispatch(markMessageFailed({ tempId, conversationId: activeConversation }));
    setUploadProgress(0);
}
```

---

## Deployment Checklist

### On Render/Railway/Your Platform:

1. ✅ Set environment variables:
   - CLOUDINARY_CLOUD_NAME
   - CLOUDINARY_API_KEY
   - CLOUDINARY_API_SECRET

2. ✅ Increase request size limits (if available in settings)

3. ✅ Check deployment logs for Cloudinary connection errors

4. ✅ Test file upload with small file first (< 1MB)

5. ✅ Check Cloudinary dashboard to see if files are being uploaded

---

## Testing Steps

### 1. Test Cloudinary Connection

Add this test endpoint temporarily:

```typescript
// backend/src/app/routers/index.ts
router.get('/test-cloudinary', async (req, res) => {
    try {
        const result = await cloudinaryUpload.api.ping();
        res.json({ success: true, message: 'Cloudinary connected', result });
    } catch (error: any) {
        res.json({ success: false, message: error.message });
    }
});
```

Visit: `https://your-backend-url.com/api/v1/test-cloudinary`

### 2. Check Logs

In your deployment platform:
- Look for "Cloudinary" errors
- Look for "File upload" errors
- Check if environment variables are loaded

### 3. Test with Postman

Test the endpoint directly:
```
POST https://your-backend-url.com/api/v1/message/send-file
Headers:
  Authorization: Bearer YOUR_TOKEN
Body (form-data):
  file: [select a small image]
  receiverId: [user_id]
  messageType: IMAGE
```

---

## Common Error Messages & Fixes

### "File upload to Cloudinary failed"
- Missing Cloudinary env variables
- Invalid Cloudinary credentials
- Network issue between server and Cloudinary

### "Request entity too large"
- Increase payload limits in app.ts
- Check deployment platform's max request size

### "Only images and documents are allowed"
- File type not in allowed list
- Update fileFilter in multer.config.ts

### CORS error
- Update CORS configuration in app.ts
- Make sure FRONTEND_URL is set correctly

---

## Quick Fix Commands

### 1. Verify Environment Variables on Render
```bash
# In Render dashboard, go to Environment tab
# Add these variables if missing:
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

### 2. Redeploy After Adding Variables
After adding environment variables, trigger a new deployment.

### 3. Check Cloudinary Usage
Go to Cloudinary dashboard → Media Library to see if files are being uploaded.

---

## If Still Not Working

1. Check browser console for exact error message
2. Check backend logs on deployment platform
3. Verify Cloudinary credentials are correct
4. Try uploading directly to Cloudinary to test credentials
5. Check if there are any firewall/network restrictions

---

## Need More Help?

Share these details:
- Deployment platform (Render, Vercel, Railway, etc.)
- Exact error message from browser console
- Backend logs from deployment platform
- Cloudinary dashboard - are files appearing there?
