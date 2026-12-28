// Esercizi cardio: si registrano a minuti e intensità (bassa, media, alta) invece che a serie, carico e ripetizioni.
// I disegni sono in cardio4.js.
export const INTENSITA = [['bassa', 'Bassa'], ['media', 'Media'], ['alta', 'Alta']];
export const INTENSITA_LABEL = Object.fromEntries(INTENSITA);

export const LIB_CARDIO = {
  treadmill_walk: {
    title: 'Camminata sul tapis roulant', cardio: true, primary: ['glutei', 'polpacci'], secondary: ['quadricipiti', 'femorali'],
    tips: ['Passo naturale, appoggia prima il tallone', 'Busto dritto, braccia che oscillano', 'Usa i corrimano solo per salire e scendere'],
  },
  treadmill_incline_walk: {
    title: 'Camminata in salita sul tapis roulant', cardio: true, primary: ['glutei', 'femorali', 'polpacci'], secondary: ['quadricipiti', 'lombari'],
    tips: ['Pendenza dal 6 al 12%, velocità da camminata', 'Non appenderti ai corrimano', 'Busto appena inclinato in avanti, passi corti'],
  },
  treadmill_run: {
    title: 'Corsa sul tapis roulant', cardio: true, primary: ['quadricipiti', 'polpacci'], secondary: ['glutei', 'femorali', 'addome'],
    tips: ['Appoggio sotto il bacino, non davanti', 'Gomiti a 90°, spalle rilassate', 'Sguardo avanti, non sui piedi'],
  },
  stationary_bike: {
    title: 'Cyclette', cardio: true, primary: ['quadricipiti'], secondary: ['glutei', 'femorali', 'polpacci'],
    tips: ['Sella all\'altezza del bacino: in basso il ginocchio resta appena piegato', 'Spingi e tira con tutto il giro del pedale', 'Busto fermo, niente dondolio'],
  },
  elliptical: {
    title: 'Ellittica', cardio: true, primary: ['quadricipiti', 'glutei'], secondary: ['femorali', 'polpacci', 'petto', 'dorso'],
    tips: ['Piedi ben appoggiati per tutto il giro', 'Spingi e tira le maniglie insieme alle gambe', 'Busto dritto, non appoggiarti in avanti'],
  },
  rowing_machine: {
    title: 'Vogatore', cardio: true, primary: ['dorso', 'quadricipiti'], secondary: ['glutei', 'femorali', 'bicipiti', 'deltoidi-post'],
    tips: ['Prima spingono le gambe, poi il busto, poi le braccia', 'Al ritorno l\'ordine è inverso: braccia, busto, gambe', 'Schiena dritta, la maniglia arriva sotto il petto'],
  },
  stair_climber: {
    title: 'Scale (stair climber)', cardio: true, primary: ['glutei', 'quadricipiti'], secondary: ['femorali', 'polpacci'],
    tips: ['Appoggia tutto il piede sul gradino', 'Tieniti leggero ai corrimano, senza scaricarci il peso', 'Busto dritto, passo regolare'],
  },
  jump_rope: {
    title: 'Salto della corda', cardio: true, primary: ['polpacci'], secondary: ['quadricipiti', 'avambracci', 'deltoidi'],
    tips: ['Salti bassi, sull\'avampiede', 'La corda gira con i polsi, gomiti vicino ai fianchi', 'Corda della lunghezza giusta: le maniglie arrivano alle ascelle'],
  },
};
