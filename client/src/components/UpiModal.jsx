// components/UpiModal.jsx
// Shows a UPI payment link and a client-side generated QR code for one
// suggested transfer. If the receiver has no UPI ID, this dialog prompts for
// one and saves it to their profile, then generates the QR code right away.

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import Modal from './Modal.jsx';
import Avatar from './Avatar.jsx';
import { api } from '../lib/api.js';
import { formatPaise } from '../lib/money.js';
import { buildUpiLink } from '../lib/upi.js';
import { useToast } from '../context/ToastContext.jsx';

export default function UpiModal({ target, tripId, onClose, onParticipantUpdated }) {
  const toast = useToast();
  const [currentUpi, setCurrentUpi] = useState(target.to.upi_id || '');
  const [upiInput, setUpiInput] = useState('');
  const [upiError, setUpiError] = useState('');
  const [savingUpi, setSavingUpi] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrAttempt, setQrAttempt] = useState(0);
  const [copied, setCopied] = useState(false);

  const upiLink = currentUpi
    ? buildUpiLink({
        upiId: currentUpi,
        name: target.to.name,
        amountPaise: target.amountPaise,
      })
    : '';

  useEffect(() => {
    if (!upiLink) {
      setQrDataUrl('');
      setQrError('');
      setQrLoading(false);
      return undefined;
    }

    let cancelled = false;
    setQrLoading(true);
    setQrError('');
    setQrDataUrl('');

    QRCode.toDataURL(upiLink, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B1437', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('Could not create the QR code. Please try again.');
          setQrLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [upiLink, qrAttempt]);

  async function handleSaveUpi(event) {
    event.preventDefault();
    setUpiError('');
    const value = upiInput.trim();
    if (!value) {
      setUpiError('Enter a UPI ID like name@bank.');
      return;
    }

    setSavingUpi(true);
    try {
      const result = await api.updateParticipant(tripId, target.to.id, { upi_id: value });
      setCurrentUpi(result.participant.upi_id || '');
      setUpiInput('');
      toast.success(`UPI ID saved for ${target.to.name}.`);
      await onParticipantUpdated();
    } catch (error) {
      setUpiError(error.message);
    } finally {
      setSavingUpi(false);
    }
  }

  async function handleCopy() {
    if (!upiLink) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API is not available');
      }
      await navigator.clipboard.writeText(upiLink);
      setCopied(true);
      toast.success('UPI link copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy automatically. Select the link and copy it manually.');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Pay with UPI"
      description={`Send ${formatPaise(target.amountPaise)} from ${target.from.name} to ${target.to.name} using any UPI app.`}
      size="lg"
      footer={
        <div className="flex justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} data-autofocus>
            Close
          </button>
        </div>
      }
    >
      {!currentUpi ? (
        <div className="mx-auto max-w-md py-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Smartphone size={26} aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-bold text-navy">
            {target.to.name} has no UPI ID yet
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Add {target.to.name}’s UPI ID to create a payment link and QR code for{' '}
            {formatPaise(target.amountPaise)}. It is saved to their profile in People.
          </p>

          <form onSubmit={handleSaveUpi} className="mt-5 text-left" noValidate>
            {upiError ? (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <p className="leading-5">{upiError}</p>
              </div>
            ) : null}
            <label htmlFor="upi-add-input" className="label">
              UPI ID for {target.to.name}
            </label>
            <input
              id="upi-add-input"
              className="input"
              value={upiInput}
              onChange={(event) => setUpiInput(event.target.value)}
              placeholder="name@bank"
              maxLength={100}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck="false"
              required
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Use the exact UPI ID from their payment app, for example a phone number or name before @.
            </p>
            <button type="submit" className="btn btn-primary mt-4 w-full" disabled={savingUpi}>
              {savingUpi ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <QrCode size={16} aria-hidden="true" />
              )}
              {savingUpi ? 'Saving...' : 'Save UPI ID and create QR'}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar name={target.to.name} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy">{target.to.name} receives</p>
                <p className="truncate text-xs text-slate-500">{currentUpi}</p>
              </div>
            </div>
            <p className="shrink-0 font-display text-2xl font-extrabold tabular-nums text-navy">
              {formatPaise(target.amountPaise)}
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-start">
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              {qrLoading ? (
                <div className="flex h-[220px] w-[220px] flex-col items-center justify-center rounded-2xl bg-white text-slate-500 ring-1 ring-slate-200">
                  <Loader2 size={24} className="animate-spin text-brand-600" aria-hidden="true" />
                  <span className="mt-2 text-xs">Creating QR code...</span>
                </div>
              ) : qrError ? (
                <div
                  role="alert"
                  className="flex h-[220px] w-[220px] flex-col items-center justify-center rounded-2xl bg-white px-4 text-center text-slate-500 ring-1 ring-slate-200"
                >
                  <AlertCircle size={22} className="text-danger-500" aria-hidden="true" />
                  <p className="mt-2 text-xs leading-5">{qrError}</p>
                  <button
                    type="button"
                    className="btn btn-secondary mt-3 min-h-[40px] px-3 text-xs"
                    onClick={() => setQrAttempt((attempt) => attempt + 1)}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    Retry
                  </button>
                </div>
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code for ${target.to.name} to receive ${formatPaise(target.amountPaise)}`}
                  width="220"
                  height="220"
                  className="h-[220px] w-[220px] rounded-2xl bg-white p-2 ring-1 ring-slate-200"
                />
              ) : null}
              <p className="mt-3 text-center text-xs text-slate-500">
                Scan with any UPI app · {target.to.name} receives {formatPaise(target.amountPaise)}
              </p>
            </div>

            <div className="min-w-0 space-y-4">
              <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-sm leading-6 text-slate-600">
                <span className="font-semibold text-navy">{target.from.name}</span> is paying{' '}
                <span className="font-semibold text-navy">{target.to.name}</span>. The QR and link already
                contain the amount shown above.
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  UPI payment link
                </p>
                <div className="mt-1.5 flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pl-3">
                  <code className="block min-w-0 flex-1 truncate text-xs text-slate-600" title={upiLink}>
                    {upiLink}
                  </code>
                  <button
                    type="button"
                    className="btn btn-secondary min-h-[40px] shrink-0 px-3 text-xs"
                    onClick={handleCopy}
                    aria-label="Copy UPI payment link"
                  >
                    {copied ? (
                      <Check size={15} className="text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy size={15} aria-hidden="true" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-800">
                TripSplit does not process the payment. After the money is transferred, close this dialog
                and use <span className="font-semibold">Mark as paid</span> to update the balances.
              </p>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
