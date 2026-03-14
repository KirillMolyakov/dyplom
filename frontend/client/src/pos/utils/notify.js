// client/src/pos/utils/notify.js
import { toast } from "sonner";

const base = {
    duration: 3500,
};

/** Успех с заголовком и необязательным описанием */
export function notifySuccess(title, description) {
    toast.success(title, {
        ...base,
        description,
    });
}

/** Ошибка с заголовком и необязательным описанием */
export function notifyError(title, description) {
    toast.error(title, {
        ...base,
        description,
    });
}

/** Информация/предупреждение */
export function notifyInfo(title, description) {
    toast(title, {
        ...base,
        description,
    });
}