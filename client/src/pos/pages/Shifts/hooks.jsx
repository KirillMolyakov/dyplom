export async function loadSummary(api, id, setTotals) {
    try {
        const t = await api(`/shifts/${id}/summary`);
        setTotals(t || null);
    } catch (e) {
        console.warn("summary load failed", e);
        setTotals(null);
    }
}

export async function loadMovements(api, id, setMoves) {
    try {
        const list = await api(`/shifts/${id}/movements`);
        setMoves((list || []).sort((a, b) => (a.ts || "").localeCompare(b.ts || "")));
    } catch (e) {
        console.warn("movements load failed", e);
        setMoves([]);
    }
}

export async function loadReconciliations(api, id, setReconList) {
    try {
        const list = await api(`/shifts/${id}/reconciliations`);
        setReconList(Array.isArray(list) ? list : []);
    } catch (e) {
        console.warn("reconciliations load failed", e);
        setReconList([]);
    }
}

export async function loadCurrent(api, setOpen, setTotals, setMoves, setReconList) {
    const cur = await api(`/shifts/current`);
    setOpen(cur || null);

    if (cur?.id) {
        await Promise.all([
            loadSummary(api, cur.id, setTotals),
            loadMovements(api, cur.id, setMoves),
            loadReconciliations(api, cur.id, setReconList),
        ]);
    } else {
        setTotals(null);
        setMoves([]);
        setReconList([]);
    }

    return cur || null;
}
