// PanTrade B2B — shared in-app confirm dialog.
// Native window.confirm() is suppressed in some in-app browsers, so a
// confirm there silently does nothing (that broke the 10-minute
// self-cancel). This modal always renders, so every confirm works.
import { AnimatePresence, motion } from 'framer-motion'

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Haan',
  cancelLabel = 'Radd karein',
  danger = false,
  onConfirm,
  onCancel,
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onCancel} />
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="relative w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#14211a]"
          >
            {title && (
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{title}</h3>
            )}
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{message}</p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={onCancel}
                className="flex-1 rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-700 dark:bg-white/10 dark:text-white"
              >
                {cancelLabel}
              </button>
              <button
                onClick={onConfirm}
                className={`flex-1 rounded-xl py-3 text-sm font-bold text-white ${danger ? 'bg-red-600' : 'bg-emerald-700'}`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
