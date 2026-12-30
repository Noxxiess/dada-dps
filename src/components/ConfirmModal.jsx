import { useState } from 'react'
import './ui.css'

export function useConfirm()
{
  const [dialog, setDialog] = useState(null)
  const [text, setText] = useState('')

  function ask(options)
  {
    setText('')
    return new Promise(resolve => setDialog({ ...options, resolve }))
  }

  function close(result)
  {
    dialog.resolve(result)
    setDialog(null)
  }

  const modal = dialog && (
    <div className="ui-overlay" onClick={e => e.target === e.currentTarget && close(null)}>
      <div className="ui-modal" role="dialog" aria-modal="true">
        <h2 className="ui-modal-title">{dialog.title}</h2>
        {dialog.message && <p className="ui-modal-text">{dialog.message}</p>}
        {dialog.input && <input className="pay-input" autoFocus placeholder={dialog.input} value={text} onChange={e => setText(e.target.value)} />}
        <div className="ui-modal-footer">
          <button className="pay-btn pay-btn--ghost" onClick={() => close(null)}>Cancel</button>
          <button className="pay-btn pay-btn--primary" onClick={() => close(dialog.input ? { text } : true)}>{dialog.confirmText || 'Confirm'}</button>
        </div>
      </div>
    </div>
  )

  return [ask, modal]
}