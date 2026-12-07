import React, { useEffect, useRef, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import type { Profile, UpdateProfileInput } from '../../types/trip';

export interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: Profile | null;
  fallbackName: string;
  fallbackEmail: string;
  onSaveProfile: (input: UpdateProfileInput) => Promise<void>;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  fallbackName,
  fallbackEmail,
  onSaveProfile,
}) => {
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setFullName(profile?.fullName || fallbackName);
      setAvatarUrl(profile?.avatarUrl || '');
      setError(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, profile, fallbackName]);

  const handleClose = () => {
    if (isSaving) return;
    setError(null);
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSaving) return;

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }

    const trimmedAvatar = avatarUrl.trim();
    if (trimmedAvatar) {
      try {
        const parsed = new URL(trimmedAvatar);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setError('Avatar URL must start with https:// or http://.');
          return;
        }
      } catch {
        setError('Please enter a valid http:// or https:// avatar URL, or leave it blank.');
        return;
      }
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSaveProfile({
        fullName: trimmedName,
        avatarUrl: trimmedAvatar || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const displayEmail = profile?.email ?? fallbackEmail;
  const previewName = fullName.trim() || fallbackName;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Profile Settings"
      description="Update your display name and avatar stored in your TripSplit profile."
      maxWidth="md"
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            type="button"
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleSubmit()}
            type="button"
            isLoading={isSaving}
          >
            Save Profile
          </Button>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 rounded-xl text-xs text-[#DC4C4C] font-medium"
          >
            {error}
          </div>
        )}

        <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#F7FBFF] border border-[#BCDDFC]/80">
          <Avatar
            name={previewName}
            avatarUrl={avatarUrl.trim() || null}
            size="lg"
            className="ring-2 ring-[#BCDDFC]"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#11145A] truncate">{previewName}</p>
            <p className="text-xs text-[#172B4D]/70 truncate">{displayEmail || 'No email on file'}</p>
          </div>
        </div>

        <Input
          label="Full Name"
          placeholder="Your full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          disabled={isSaving}
          required
        />

        <Input
          label="Avatar Image URL (Optional)"
          type="url"
          placeholder="https://example.com/avatar.jpg"
          value={avatarUrl}
          onChange={(e) => setAvatarUrl(e.target.value)}
          disabled={isSaving}
          helperText="Leave blank to use your initials badge."
        />

        <Input
          label="Account Email (Read-Only)"
          type="email"
          value={displayEmail}
          disabled
          readOnly
          helperText="Email is managed by Supabase Auth and cannot be edited here."
        />
      </form>
    </Modal>
  );
};
