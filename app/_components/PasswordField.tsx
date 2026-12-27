'use client';
import {useId, useState, type CSSProperties, type InputHTMLAttributes} from 'react';

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  style?: CSSProperties;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange' | 'type' | 'style'>;

/** حقل كلمة مرور مع زر إظهار/إخفاء، ووصفه بالعربية لقارئ الشاشة. */
export function PasswordField({id, value, onChange, style, ...rest}: Props) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [visible, setVisible] = useState(false);
  const {marginTop, ...inputStyle} = style ?? {};
  return (
    <div style={{position: 'relative', marginTop, direction: 'rtl'}}>
      <input
        {...rest}
        id={inputId}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{...inputStyle, marginTop: 0, direction: 'rtl', paddingInlineEnd: 72}}
      />
      <button
        type="button"
        aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        aria-pressed={visible}
        aria-controls={inputId}
        onClick={() => setVisible(v => !v)}
        style={{
          position: 'absolute', insetInlineEnd: 6, top: '50%', transform: 'translateY(-50%)',
          minWidth: 58, minHeight: 36, padding: '0 8px', border: 0, borderRadius: 8,
          background: 'transparent', color: '#0e7490', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer',
        }}
      >
        {visible ? 'إخفاء' : 'إظهار'}
      </button>
    </div>
  );
}
