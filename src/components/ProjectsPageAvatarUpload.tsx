import React, { useRef, useState } from 'react';
import { Upload, X, AlertCircle } from 'lucide-react';

interface ProjectsPageAvatarUploadProps {
  onAvatarUpload: (url: string) => void;
  initialPreview?: string;
  isLoading?: boolean;
  error?: string;
  providerType?: 'talent' | 'team' | 'agency';
}

export default function ProjectsPageAvatarUpload({
  onAvatarUpload,
  initialPreview,
  isLoading = false,
  error,
  providerType = 'talent',
}: ProjectsPageAvatarUploadProps) {
  const [preview, setPreview] = useState<string | null>(initialPreview || null);
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState<string | null>(error);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setLocalError(null);

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setLocalError('Please upload a valid image (JPEG, PNG, GIF, or WebP)');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setLocalError('File size must be less than 5MB');
      return;
    }

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => {
      setPreview(e.target?.result as string);
    };
    reader.readAsDataURL(file);

    // Upload to B2
    await uploadToB2(file);
  };

  const uploadToB2 = async (file: File) => {
    setUploading(true);
    try {
      const userId = (await import('../lib/supabase')).supabase.auth.user()?.id;
      if (!userId) {
        setLocalError('User not authenticated');
        return;
      }

      // Construct filename with folder path
      const filename = `projects_page_avatars/${userId}/${Date.now()}_${file.name}`;

      // Step 1: Get signed URL from edge function
      const { data: signedData, error: signedError } = await (
        await import('../lib/supabase')
      ).supabase.functions.invoke('get-signed-upload-url', {
        body: {
          filename,
          contentType: file.type,
        },
      });

      if (signedError || !signedData?.signedUrl) {
        throw new Error(signedError?.message || 'Failed to get signed URL');
      }

      // Step 2: Upload file to B2 using signed URL
      const uploadResponse = await fetch(signedData.signedUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type,
        },
        body: file,
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file to B2');
      }

      // Step 3: Call edge function to get public URL
      const { data: urlData, error: urlError } = await (
        await import('../lib/supabase')
      ).supabase.functions.invoke('upload-to-b2', {
        body: {
          file,
          filename,
          contentType: file.type,
        },
      });

      if (urlError || !urlData?.publicUrl) {
        throw new Error(urlError?.message || 'Failed to generate public URL');
      }

      // Success: pass URL to parent
      onAvatarUpload(urlData.publicUrl);
      setLocalError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      setLocalError(message);
      setPreview(null);
    } finally {
      setUploading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium text-gray-300">
        {providerType === 'talent' ? 'Profile Picture' : 'Logo/Avatar'}
      </label>

      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
          dragActive
            ? 'border-rose-400 bg-rose-500/10'
            : 'border-white/20 bg-white/5 hover:border-rose-400/50 hover:bg-rose-500/5'
        } ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          disabled={uploading || isLoading}
          className="hidden"
        />

        {preview ? (
          <div className="space-y-3">
            <img
              src={preview}
              alt="Preview"
              className="w-24 h-24 mx-auto rounded-lg object-cover border border-white/20"
            />
            <div className="space-y-1">
              <p className="text-sm font-medium text-white">Image selected</p>
              <p className="text-xs text-gray-400">
                {uploading ? 'Uploading to B2...' : 'Click to change'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Upload className="w-8 h-8 mx-auto text-gray-400" />
            <div>
              <p className="text-sm font-medium text-white">
                Drag and drop your {providerType === 'talent' ? 'photo' : 'logo'}
              </p>
              <p className="text-xs text-gray-400">or click to browse (Max 5MB)</p>
            </div>
          </div>
        )}

        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40">
            <div className="text-center">
              <div className="inline-block w-6 h-6 border-2 border-rose-400 border-t-transparent rounded-full animate-spin mb-2" />
              <p className="text-xs text-white">Uploading...</p>
            </div>
          </div>
        )}
      </div>

      {localError && (
        <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-300">{localError}</p>
        </div>
      )}

      {preview && !uploading && !localError && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            setPreview(null);
          }}
          className="flex items-center justify-center gap-2 w-full py-2 text-sm text-gray-300 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
          Remove image
        </button>
      )}
    </div>
  );
}
