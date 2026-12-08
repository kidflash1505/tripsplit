import React, { useEffect, useRef, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export interface ConfirmActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: string;
  details?: React.ReactNode;
  confirmLabel?: string;
  confirmVariant?: 'danger' | 'primary';
  isConfirming?: boolean;
  confirmDisabled?: boolean;
  error?: string | null;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  isConfirming = false,
  confirmDisabled = false,
  error = null,
}) => {
  const [isPending, setIsPending] = useState(false);
  const inFlightRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      inFlightRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      inFlightRef.current = false;
      setIsPending(false);
    }
  }, [isOpen]);

  const isBusy = isConfirming || isPending;

  const handleClose = () => {
    if (isBusy || inFlightRef.current) return;
    onClose();
  };

  const handleConfirmClick = async () => {
    if (isBusy || inFlightRef.current || confirmDisabled) return;
    inFlightRef.current = true;
    setIsPending(true);
    try {
      await onConfirm();
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) {
        setIsPending(false);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      description={description}
      maxWidth="sm"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isBusy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            size="sm"
            isLoading={isBusy}
            disabled={isBusy || confirmDisabled}
            onClick={() => void handleConfirmClick()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && (
          <div
            role="alert"
            className="p-3 bg-negative-bg border border-negative-border rounded-xl text-xs text-negative font-medium"
          >
            {error}
          </div>
        )}
        {details}
      </div>
    </Modal>
  );
};
