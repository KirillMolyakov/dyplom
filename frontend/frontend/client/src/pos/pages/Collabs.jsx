// client/src/pos/pages/Collabs.jsx
import { useEffect, useMemo, useState } from "react";

const violet = "#b026ff";

/* ---------------- tiny fetch helper ---------------- */
async function api(method, url, body) {
    const opts = { method, headers: { "Content-Type": "application/json" }, credentials: "include" };
    if (body) opts.body = JSON.stringify(body);
    const r = await fetch(url, opts);
    let data = null; try { data = await r.json(); } catch {}
    if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
    return data ?? {};
}
const get = (u)=>api("GET",u);
const post=(u,b)=>api("POST",u,b);
const patch=(u,b)=>api("PATCH",u,b);
const del=(u)=>api("DELETE",u);

/* ---------------- page ---------------- */
export default function Collabs() {
    const [tab, setTab] = useState("partners"); // partners | campaigns
    const [loading, setLoading] = useState(false);
    const [partners, setPartners] = useState([]);
    const [camps, setCamps] = useState([]);
    const [q, setQ] = useState("");

    const [editPartner, setEditPartner] = useState(null);
    const [editCamp, setEditCamp] = useState(null);

    async function load() {
        setLoading(true);
        try {
            // без селектора магазинов — работаем в рамках текущего shop_id из контекста
            const [ps, cs] = await Promise.allSettled([
                get(`/api/partners`),
                get(`/api/collabs`),
            ]);
            const partnersOk = ps.status === "fulfilled" ? (ps.value?.rows || ps.value || []) : [];
            const campsOk    = cs.status === "fulfilled" ? (cs.value?.rows || cs.value || []) : [];
            setPartners(Array.isArray(partnersOk) ? partnersOk : []);
            setCamps(Array.isArray(campsOk) ? campsOk : []);
        } catch {
            setPartners([]); setCamps([]);
        } finally { setLoading(false); }
    }
    useEffect(() => { load(); }, []);

    const filteredPartners = useMemo(()=>{
        const s=q.trim().toLowerCase(); if(!s) return partners;
        return partners.filter(p=>[
            p.name, p.type, p.contact_name, p.instagram, p.phone
        ].filter(Boolean).some(v=>String(v).toLowerCase().includes(s)));
    },[partners,q]);

    const filteredCamps = useMemo(()=>{
        const s=q.trim().toLowerCase(); if(!s) return camps;
        return camps.filter(c=>{
            const pk = partners.find(p=>p.id===c.partner_id)?.name || "";
            return [c.title,c.kind,c.discount_type,pk].some(v=>String(v||"").toLowerCase().includes(s));
        });
    },[camps,q,partners]);

    return (
        <div className="mx-auto w-full max-w-6xl space-y-4">
            {/* HEADER */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-semibold">Партнёры и акции</h1>
                <div className="inline-flex rounded-2xl p-1 border" style={{borderColor: violet}}>
                    <TabBtn active={tab==="partners"} onClick={()=>setTab("partners")}>Партнёры</TabBtn>
                    <TabBtn active={tab==="campaigns"} onClick={()=>setTab("campaigns")}>Акции</TabBtn>
                </div>
            </div>

            {/* TOOLS */}
            <div className="flex items-center gap-2">
                <input
                    value={q}
                    onChange={e=>setQ(e.target.value)}
                    placeholder="Поиск…"
                    className="w-full px-3 py-2 rounded-xl bg-transparent border text-white/90"
                    style={{borderColor: violet}}
                />
                {tab==="partners" ? (
                    <Button
                        onClick={()=>setEditPartner({
                            id:null,name:"",type:"COFFEE",contact_name:"",phone:"",instagram:"",status:"ACTIVE"
                        })}
                    >+ Партнёр</Button>
                ) : (
                    <Button
                        onClick={()=>setEditCamp({
                            id:null, partner_id:null, title:"",
                            kind:"CROSS_DISCOUNT", discount_type:"PERCENT", discount_value:15,
                            date_start:today(), date_end:today(), is_active:true, notes:""
                        })}
                    >+ Акция</Button>
                )}
            </div>

            {/* LISTS */}
            {loading && <div className="text-white/70">Загрузка…</div>}

            {tab==="partners" ? (
                <Card>
                    {filteredPartners.length===0 ? (
                        <Empty>Партнёров пока нет</Empty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="text-white/60">
                            <tr>
                                <Th>Название</Th><Th>Тип</Th><Th>Контакт</Th><Th>Телефон</Th><Th>Instagram</Th><Th>Статус</Th>
                                <Th className="text-right">Действия</Th>
                            </tr>
                            </thead>
                            <tbody>
                            {filteredPartners.map(p=>(
                                <tr key={p.id} className="border-t border-white/10">
                                    <Td>{p.name}</Td>
                                    <Td>{prettyType(p.type)}</Td>
                                    <Td>{p.contact_name || "—"}</Td>
                                    <Td>{p.phone || "—"}</Td>
                                    <Td>{p.instagram ? <a className="text-blue-400 underline" href={insta(p.instagram)} target="_blank" rel="noreferrer">@{String(p.instagram).replace(/^@/,"")}</a> : "—"}</Td>
                                    <Td>{p.status}</Td>
                                    <Td className="text-right">
                                        <RowActions
                                            onEdit={()=>setEditPartner(p)}
                                            onDelete={async()=>{
                                                if(!confirm("Удалить партнёра?")) return;
                                                await del(`/api/partners/${p.id}`); await load();
                                            }}
                                        />
                                    </Td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </Card>
            ) : (
                <Card>
                    {filteredCamps.length===0 ? (
                        <Empty>Акций пока нет</Empty>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="text-white/60">
                            <tr>
                                <Th>Название</Th><Th>Партнёр</Th><Th>Формат</Th><Th>Скидка</Th><Th>Даты</Th><Th>Статус</Th>
                                <Th className="text-right">Действия</Th>
                            </tr>
                            </thead>
                            <tbody>
                            {filteredCamps.map(c=>{
                                const partner = partners.find(p=>p.id===c.partner_id);
                                const disc = c.discount_type==="PERCENT" ? `${Number(c.discount_value)}%` : `${Number(c.discount_value).toFixed(2)} BYN`;
                                return (
                                    <tr key={c.id} className="border-t border-white/10">
                                        <Td>{c.title}</Td>
                                        <Td>{partner?.name || `#${c.partner_id}`}</Td>
                                        <Td>{prettyKind(c.kind)}</Td>
                                        <Td>{disc}</Td>
                                        <Td>
                                            <div className="inline-flex items-center gap-2">
                                                <span>{c.date_start} — {c.date_end}</span>
                                                <Badge active={isTodayBetween(c.date_start, c.date_end)} />
                                            </div>
                                        </Td>
                                        <Td>{c.is_active ? "ACTIVE" : "PAUSED"}</Td>
                                        <Td className="text-right">
                                            <RowActions
                                                onEdit={()=>setEditCamp(c)}
                                                onDelete={async()=>{
                                                    if(!confirm("Удалить кампанию?")) return;
                                                    await del(`/api/collabs/${c.id}`); await load();
                                                }}
                                            />
                                        </Td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    )}
                </Card>
            )}

            {/* MODALS */}
            {editPartner && (
                <Modal title={editPartner.id ? "Редактировать партнёра" : "Новый партнёр"} onClose={()=>setEditPartner(null)}>
                    <FormGrid>
                        <Field label="Название"><Input value={editPartner.name} onChange={v=>setEditPartner(s=>({...s,name:v}))} /></Field>
                        <Field label="Тип">
                            <Select value={editPartner.type} onChange={v=>setEditPartner(s=>({...s,type:v}))}>
                                <option value="COFFEE">Кофейня</option>
                                <option value="BAR">Бар</option>
                                <option value="SALON">Салон/Барбершоп</option>
                                <option value="OTHER">Другое</option>
                            </Select>
                        </Field>
                        <Field label="Контактное лицо"><Input value={editPartner.contact_name||""} onChange={v=>setEditPartner(s=>({...s,contact_name:v}))} /></Field>
                        <Field label="Телефон"><Input value={editPartner.phone||""} onChange={v=>setEditPartner(s=>({...s,phone:v}))} /></Field>
                        <Field label="Instagram (@user)"><Input value={editPartner.instagram||""} onChange={v=>setEditPartner(s=>({...s,instagram:v}))} /></Field>
                        <Field label="Статус">
                            <Select value={editPartner.status||"ACTIVE"} onChange={v=>setEditPartner(s=>({...s,status:v}))}>
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="PAUSED">PAUSED</option>
                                <option value="ENDED">ENDED</option>
                            </Select>
                        </Field>
                    </FormGrid>

                    <ModalFooter
                        onCancel={()=>setEditPartner(null)}
                        onSave={async ()=>{
                            const v=editPartner;
                            if(v.id) await patch(`/api/partners/${v.id}`, v);
                            else await post(`/api/partners`, v);
                            setEditPartner(null); await load();
                        }}
                    />
                </Modal>
            )}

            {editCamp && (
                <Modal title={editCamp.id ? "Редактировать акцию" : "Новая акция"} onClose={()=>setEditCamp(null)}>
                    <FormGrid>
                        <Field label="Партнёр">
                            <Select
                                value={editCamp.partner_id || ""}
                                onChange={v=>{
                                    const pid = Number(v)||null;
                                    setEditCamp(s=>({ ...s, partner_id: pid }));
                                }}>
                                <option value="">— выберите —</option>
                                {partners.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                            </Select>
                        </Field>
                        <Field label="Название акции"><Input value={editCamp.title} onChange={v=>setEditCamp(s=>({...s,title:v}))} /></Field>
                        <Field label="Формат">
                            <Select value={editCamp.kind} onChange={v=>setEditCamp(s=>({...s,kind:v}))}>
                                <option value="CROSS_DISCOUNT">Кросс-скидка</option>
                            </Select>
                        </Field>
                        <Field label="Тип скидки">
                            <Select value={editCamp.discount_type} onChange={v=>setEditCamp(s=>({...s,discount_type:v}))}>
                                <option value="PERCENT">% (процент)</option>
                                <option value="ABS">BYN (фикс)</option>
                            </Select>
                        </Field>
                        <Field label="Значение">
                            <Input type="number" step="0.01" value={editCamp.discount_value}
                                   onChange={v=>setEditCamp(s=>({...s,discount_value:v}))} />
                        </Field>
                        <Field label="Дата начала"><Input type="date" value={editCamp.date_start} onChange={v=>setEditCamp(s=>({...s,date_start:v}))} /></Field>
                        <Field label="Дата конца"><Input type="date" value={editCamp.date_end} onChange={v=>setEditCamp(s=>({...s,date_end:v}))} /></Field>
                        <Field label="Статус">
                            <Select value={editCamp.is_active ? "1" : "0"} onChange={v=>setEditCamp(s=>({...s,is_active:v==="1"}))}>
                                <option value="1">ACTIVE</option>
                                <option value="0">PAUSED</option>
                            </Select>
                        </Field>
                        <Field label="Заметки" wide>
                            <Textarea rows={3} value={editCamp.notes||""} onChange={v=>setEditCamp(s=>({...s,notes:v}))} />
                        </Field>
                    </FormGrid>

                    <ModalFooter
                        onCancel={()=>setEditCamp(null)}
                        onSave={async ()=>{
                            const v=editCamp;
                            if(!v.partner_id){ alert("Выберите партнёра"); return; }
                            if(v.id) await patch(`/api/collabs/${v.id}`, v);
                            else await post(`/api/collabs`, v);
                            setEditCamp(null); await load();
                        }}
                    />
                </Modal>
            )}
        </div>
    );
}

/* ---------------- atoms / ui ---------------- */
function Card({children}) {
    return (
        <div className="rounded-2xl border overflow-hidden bg-black/30"
             style={{borderColor: violet}}>
            {children}
        </div>
    );
}
function Button({children, onClick}) {
    return (
        <button onClick={onClick}
                className="px-3 py-2 rounded-xl border"
                style={{borderColor: violet, boxShadow:`0 0 10px ${violet}33`}}>
            {children}
        </button>
    );
}
function TabBtn({active, children, onClick}) {
    return (
        <button onClick={onClick}
                className={`px-3 py-1.5 rounded-xl ${active?"text-white":"text-white/70"}`}
                style={{ border: `1px solid ${violet}`, boxShadow: active ? `0 0 16px ${violet}` : "none" }}>
            {children}
        </button>
    );
}
function Badge({active}) {
    return (
        <span className="px-2 py-0.5 rounded-full text-xs"
              style={{border:`1px solid ${active?violet:"#444"}`, color: active ? "#fff" : "#bbb"}}>
      {active? "Активно сегодня":"Вне дат"}
    </span>
    );
}
function Th({children, className=""}) { return <th className={`px-3 py-2 ${className}`}>{children}</th>; }
function Td({children, className=""}) { return <td className={`px-3 py-2 ${className}`}>{children}</td>; }
function Empty({children}) { return <div className="p-6 text-center text-white/60">{children}</div>; }
function RowActions({onEdit, onDelete}) {
    return (
        <div className="inline-flex items-center gap-2">
            <button onClick={onEdit} className="px-2 py-1 rounded-lg border text-xs" style={{borderColor: violet}}>Изм.</button>
            <button onClick={onDelete} className="px-2 py-1 rounded-lg border text-xs" style={{borderColor: violet}}>Удал.</button>
        </div>
    );
}

/* ----------- modal ----------- */
function Modal({title, onClose, children}) {
    return (
        <div className="fixed inset-0 z-50 grid place-items-center">
            <div className="absolute inset-0 bg-black/70" onClick={onClose} />
            <div className="relative w-full max-w-3xl bg-black border rounded-2xl p-5"
                 style={{borderColor: violet, boxShadow:`0 0 24px ${violet}99`}}>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <button onClick={onClose} className="text-white/70">✕</button>
                </div>
                <div className="space-y-4">{children}</div>
            </div>
        </div>
    );
}
function ModalFooter({onCancel, onSave}) {
    return (
        <div className="flex items-center justify-end gap-2 pt-2">
            <button onClick={onCancel} className="px-3 py-2 rounded-xl border" style={{borderColor: violet}}>Отмена</button>
            <button onClick={onSave} className="px-3 py-2 rounded-xl border"
                    style={{borderColor: violet, boxShadow:`0 0 14px ${violet}`}}>Сохранить</button>
        </div>
    );
}

/* ----------- form controls ----------- */
function Input({value, onChange, type="text"}) {
    return (
        <input type={type} value={value}
               onChange={e=>onChange(type==="number"?e.target.value: e.target.value)}
               className="w-full px-3 py-2 rounded-xl bg-transparent border text-white/90 focus:outline-none"
               style={{borderColor: violet}} />
    );
}
function Textarea({value, onChange, rows=3}) {
    return (
        <textarea rows={rows} value={value} onChange={e=>onChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-transparent border text-white/90 focus:outline-none"
                  style={{borderColor: violet}} />
    );
}
function Select({value, onChange, children}) {
    return (
        <select value={value} onChange={e=>onChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-transparent border text-white/90 focus:outline-none"
                style={{borderColor: violet}}>
            {children}
        </select>
    );
}
function Field({label, wide=false, children}) {
    return (
        <label className={`${wide?"sm:col-span-2":""}`}>
            <div className="text-xs mb-1 text-white/60">{label}</div>
            {children}
        </label>
    );
}
function FormGrid({children}) {
    return <div className="grid sm:grid-cols-2 gap-3">{children}</div>;
}

/* ---------------- utils ---------------- */
function today(){
    const d=new Date(); return d.toISOString().slice(0,10);
}
function isTodayBetween(a,b){
    const t=today(); return String(a)<=t && t<=String(b);
}
function prettyType(t){ return t==="COFFEE"?"Кофейня":t==="BAR"?"Бар":t==="SALON"?"Салон/Барбершоп":"Другое"; }
function prettyKind(k){ return k==="CROSS_DISCOUNT"?"Кросс-скидка":k; }
function insta(s){ return `https://instagram.com/${String(s).replace(/^@/,"")}`; }
