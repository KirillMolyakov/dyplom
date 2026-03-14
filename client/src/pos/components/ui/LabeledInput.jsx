const violet = "#b026ff";
export function LabeledInput({
                                 label, init, onBlurSave, placeholder = "", type = "text",
                                 inputMode = "decimal", disabled = false, className = ""
                             }) {
    return (
        <label className={`block text-xs text-white/70 ${className}`}>
            {label}
            <input
                defaultValue={init}
                placeholder={placeholder}
                type={type}
                inputMode={inputMode}
                disabled={disabled}
                onBlur={(e) => onBlurSave?.(e.target.value)}
                className="mt-1 w-full px-2 py-1.5 rounded bg-black/60 border text-white disabled:opacity-60"
                style={{ borderColor: violet }}
            />
        </label>
    );
}
export default LabeledInput;