import { Card } from "../ui/Card.jsx";
import { fmt2 } from "../../utils/fmt.js";

export default function DashboardTopTiles({ totals }) {
    return (
        <div className="grid md:grid-cols-4 gap-4 my-4">
            <Card><h3 className="font-semibold mb-1">Выручка</h3><div className="text-2xl font-bold">{fmt2(totals?.revenue)} BYN</div></Card>
            <Card><h3 className="font-semibold mb-1">Прибыль</h3><div className="text-2xl font-bold">{fmt2(totals?.profit)} BYN</div></Card>
            <Card><h3 className="font-semibold mb-1">Средний чек</h3><div className="text-2xl font-bold">{fmt2(totals?.avg_check)} BYN</div></Card>
            <Card><h3 className="font-semibold mb-1">Позиции</h3><div className="text-2xl font-bold">{fmt2(totals?.items)}</div></Card>
        </div>
    );
}
