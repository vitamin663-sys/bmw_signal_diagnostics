'use strict';
const enumNum = (x, names) => (typeof x === 'number' ? x : typeof x === 'string' && names[x.toUpperCase()] !== undefined ? names[x.toUpperCase()] : null);
function brakeState(key, value) {
    const epb = key === 'parkingBrake';
    const rawValue = value && typeof value === 'object' ? value[epb ? 'statusParkingBrake' : 'statusAutoH'] : value;
    const n = enumNum(rawValue, epb ? {
        PARKBREMSE_MECHANISCH_NICHT_FESTGESTELLT: 0, PARKBREMSE_MECHANISCH_FESTGESTELLT: 1,
        PARKBREMSE_IM_STELLVORGANG_LOESEN: 2, PARKBREMSE_IM_STELLVORGANG_FESTSTELLEN: 4
    } : {
        AUTOH_AKTIVIERT_UND_HAELT_FAHRZEUG_NICHT: 1, AUTOH_AKTIVIERT_UND_HAELT_FAHRZEUG: 2
    });
    const names = epb ? { 0: 'released', 1: 'applied', 2: 'releasing', 4: 'applying' } :
        { 0: 'off', 1: 'ready', 2: 'holding' };
    return names[n] || null;
}

module.exports = brakeState;
