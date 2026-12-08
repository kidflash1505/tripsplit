import React from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Copy, Check, Sparkles, Layers, Palette, Type, Smartphone } from 'lucide-react';

export interface DesignSpecsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DesignSpecsModal: React.FC<DesignSpecsModalProps> = ({ isOpen, onClose }) => {
  const [copiedHex, setCopiedHex] = React.useState<string | null>(null);

  const colors = [
    { name: 'Deep Navy', role: 'Headings & Main Brand Navigation', hex: '#0B1238', class: 'bg-[#0B1238] text-white' },
    { name: 'Azure / Sky Blue', role: 'Primary CTAs, Active States & Highlights', hex: '#0284C7', class: 'bg-[#0284C7] text-white' },
    { name: 'Very Light Blue', role: 'Canvas Overall Background', hex: '#F0F7FF', class: 'bg-[#F0F7FF] text-[#0B1238] border border-[#D4E7FA]' },
    { name: 'Subtle Sky Border', role: 'Card Hairline Borders & Dividers', hex: '#D4E7FA', class: 'bg-[#D4E7FA] text-[#0B1238]' },
    { name: 'Card Background', role: 'Raised Surfaces & Dialogs', hex: '#FFFFFF', class: 'bg-white text-[#0B1238] border border-[#D4E7FA]' },
    { name: 'Crisp Orange', role: 'Small Micro-Accents, Flags & Badges', hex: '#F28C28', class: 'bg-[#F28C28] text-white' },
    { name: 'Positive Green', role: 'Receives Money / Owed Surplus', hex: '#0D9488', class: 'bg-[#0D9488] text-white' },
    { name: 'Negative Red', role: 'Owes Money / Outstanding Debt', hex: '#E11D48', class: 'bg-[#E11D48] text-white' },
  ];

  const copyToClipboard = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1500);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="TripSplit Design System & Token Specifications"
      description="Visual concept architecture, token references, and design system rules for implementation."
      maxWidth="lg"
      footer={
        <Button variant="azure" size="sm" onClick={onClose}>
          Done Exploring
        </Button>
      }
    >
      <div className="space-y-6 text-sm">
        {/* Architectural summary */}
        <div className="p-4 rounded-xl bg-[#F0F8FF] border border-[#D4E7FA] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
            <Sparkles className="w-4 h-4 text-[#F28C28]" />
            <span>Hybrid Concept: Travel Itinerary + Fintech Ledger</span>
          </div>
          <p className="text-xs text-[#1E293B] leading-relaxed">
            Blends the emotional discovery of luxury travel booking (rich route stops, transport cards, destination badges) with the numerical precision of a modern fintech platform (tabular balance tracking, equal/exact splits, and minimum-transaction settlement).
          </p>
        </div>

        {/* Color Palette */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B1238] mb-3 flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#0284C7]" />
            <span>Color Direction Tokens</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {colors.map((c) => (
              <div
                key={c.name}
                onClick={() => copyToClipboard(c.hex)}
                className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#D4E7FA] hover:border-[#0284C7] cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg ${c.class} flex items-center justify-center shrink-0 shadow-2xs font-mono text-[10px]`} />
                  <div>
                    <p className="text-xs font-bold text-[#0B1238]">{c.name}</p>
                    <p className="text-[11px] text-[#64748B]">{c.role}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 font-mono text-xs font-semibold text-[#0284C7]">
                  <span>{c.hex}</span>
                  {copiedHex === c.hex ? (
                    <Check className="w-3.5 h-3.5 text-[#0D9488]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 opacity-50" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Typography Scale */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B1238] mb-3 flex items-center gap-2">
            <Type className="w-4 h-4 text-[#0284C7]" />
            <span>Typography System</span>
          </h4>
          <div className="p-4 bg-white rounded-xl border border-[#D4E7FA] space-y-3">
            <div className="flex items-baseline justify-between border-b border-[#F0F7FF] pb-2">
              <span className="text-xl font-extrabold text-[#0B1238]">Display 24–32px / ExtraBold</span>
              <span className="text-xs font-mono text-[#64748B]">Plus Jakarta Sans (Titles)</span>
            </div>
            <div className="flex items-baseline justify-between border-b border-[#F0F7FF] pb-2">
              <span className="text-base font-bold text-[#0B1238]">Heading 16–18px / Bold</span>
              <span className="text-xs font-mono text-[#64748B]">Card Headers & Sections</span>
            </div>
            <div className="flex items-baseline justify-between border-b border-[#F0F7FF] pb-2">
              <span className="text-sm text-[#1E293B]">Body 14px / Regular (65–75ch)</span>
              <span className="text-xs font-mono text-[#64748B]">Readable Prose</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold font-mono text-[#0D9488] tabular-nums">$3,420.00 / Tabular Figures</span>
              <span className="text-xs font-mono text-[#64748B]">JetBrains Mono (Financials)</span>
            </div>
          </div>
        </div>

        {/* Component Design Rules */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B1238] mb-3 flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0284C7]" />
            <span>Card, Spacing & Elevation Architecture</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#1E293B]">
            <div className="p-3 bg-[#FAFDFE] rounded-xl border border-[#D4E7FA]">
              <span className="font-bold text-[#0B1238] block mb-1">Card Architecture</span>
              Pure white `#FFFFFF`, `rounded-2xl` (16px), subtle `1px border #D4E7FA`, layered low-contrast ambient shadow `rgba(11,18,56,0.05)`.
            </div>
            <div className="p-3 bg-[#FAFDFE] rounded-xl border border-[#D4E7FA]">
              <span className="font-bold text-[#0B1238] block mb-1">Button Hierarchy</span>
              Primary CTAs use sky-blue `#0284C7` with 2:1 horizontal padding. Secondary actions use `#E0F2FE`. Critical modals use authoritative `#0B1238`.
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
