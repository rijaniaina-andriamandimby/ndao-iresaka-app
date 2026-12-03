import { useId } from 'react'

// Champ de formulaire : label + icône à gauche + élément optionnel à droite
export default function Field({ label, icon: Icon, as: Tag = 'input', trailing, ...props }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`field-box ${Icon ? 'has-icon' : ''} ${trailing ? 'has-trail' : ''}`}>
        {Icon && <Icon className="lead" size={18} aria-hidden="true" />}
        <Tag id={id} {...props} />
        {trailing && <div className="trail">{trailing}</div>}
      </div>
    </div>
  )
}
