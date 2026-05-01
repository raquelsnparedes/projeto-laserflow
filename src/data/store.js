const crypto = require("crypto");

const USER_ROLES = ["administrador", "medico", "secretaria"];
const PATIENT_STATUSES = [
  "indicada",
  "em_tratamento",
  "tratamento_concluido",
  "desistente"
];
const SESSION_STATUSES = [
  "pendente_agendamento",
  "pre_agendada",
  "confirmada",
  "remarcar",
  "concluida",
  "cancelada"
];

const users = [];
const patients = [];
const sessions = [];
const TOKEN_SECRET = "laserflow-local-secret";

function nowIso() {
  return new Date().toISOString();
}

function generateId() {
  return crypto.randomUUID();
}

function sanitizeUser(user) {
  const { senha, ...safeUser } = user;
  return safeUser;
}

function toBase64Url(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, "base64").toString("utf8");
}

function signToken(payload) {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = toBase64Url(JSON.stringify(header));
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function verifyToken(token) {
  const parts = String(token).split(".");

  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  const expectedSignature = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  if (signature !== expectedSignature) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(encodedPayload));
    if (!payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) {
      return null;
    }

    return payload;
  } catch (_error) {
    return null;
  }
}

function createUser({ nome, login, senha, perfil }) {
  const timestamp = nowIso();
  const user = {
    id: generateId(),
    nome,
    login,
    senha,
    perfil,
    createdAt: timestamp
  };

  users.push(user);
  return sanitizeUser(user);
}

function findUserByLogin(login) {
  return users.find((user) => user.login.toLowerCase() === String(login).toLowerCase());
}

function findUserById(id) {
  return users.find((user) => user.id === id);
}

function issueToken(user) {
  const expiresIn = 3600;
  const accessToken = signToken({
    sub: user.id,
    login: user.login,
    perfil: user.perfil,
    exp: Math.floor(Date.now() / 1000) + expiresIn
  });

  return {
    accessToken,
    tokenType: "Bearer",
    expiresIn,
    user: sanitizeUser(user)
  };
}

function findUserByToken(token) {
  const payload = verifyToken(token);
  if (!payload) {
    return null;
  }

  const user = findUserById(payload.sub);
  return user ? sanitizeUser(user) : null;
}

function createPatient({ nome, telefone, motivoIndicacao, indicadaPor }) {
  const timestamp = nowIso();
  const patient = {
    id: generateId(),
    nome,
    telefone,
    motivoIndicacao,
    status: "indicada",
    indicadaPor,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  patients.push(patient);

  for (let ordem = 1; ordem <= 3; ordem += 1) {
    sessions.push({
      id: generateId(),
      patientId: patient.id,
      ordem,
      status: "pendente_agendamento",
      scheduledAt: null,
      createdAt: timestamp,
      updatedAt: timestamp
    });
  }

  return getPatientDetails(patient.id);
}

function getPatientSessions(patientId) {
  return sessions
    .filter((session) => session.patientId === patientId)
    .sort((a, b) => a.ordem - b.ordem);
}

function getPatientById(patientId) {
  return patients.find((patient) => patient.id === patientId);
}

function getPatientDetails(patientId) {
  const patient = getPatientById(patientId);

  if (!patient) {
    return null;
  }

  return {
    ...patient,
    sessions: getPatientSessions(patientId)
  };
}

function getSessionById(sessionId) {
  return sessions.find((session) => session.id === sessionId);
}

function updatePatientStatusFromSessions(patientId) {
  const patient = getPatientById(patientId);

  if (!patient || patient.status === "desistente") {
    return patient;
  }

  const patientSessions = getPatientSessions(patientId);
  const concludedCount = patientSessions.filter((session) => session.status === "concluida").length;

  if (concludedCount >= 3) {
    patient.status = "tratamento_concluido";
  } else if (concludedCount >= 1) {
    patient.status = "em_tratamento";
  } else {
    patient.status = "indicada";
  }

  patient.updatedAt = nowIso();
  return patient;
}

function registerDesistance(patientId, motivo) {
  const patient = getPatientById(patientId);

  if (!patient) {
    return null;
  }

  if (patient.status === "desistente") {
    return { conflict: "Paciente ja esta marcada como desistente." };
  }

  const timestamp = nowIso();
  patient.status = "desistente";
  patient.updatedAt = timestamp;

  getPatientSessions(patientId).forEach((session) => {
    if (session.status !== "concluida") {
      session.status = "cancelada";
      session.scheduledAt = null;
      session.updatedAt = timestamp;
    }
  });

  return {
    ...getPatientDetails(patientId),
    motivoDesistencia: motivo || undefined
  };
}

function listPatients({ status, nome, telefone, page, size }) {
  let filtered = [...patients];

  if (status) {
    filtered = filtered.filter((patient) => patient.status === status);
  }

  if (nome) {
    const normalized = String(nome).toLowerCase();
    filtered = filtered.filter((patient) => patient.nome.toLowerCase().includes(normalized));
  }

  if (telefone) {
    const normalized = String(telefone).toLowerCase();
    filtered = filtered.filter((patient) => patient.telefone.toLowerCase().includes(normalized));
  }

  const total = filtered.length;
  const start = (page - 1) * size;
  const items = filtered.slice(start, start + size);

  return { items, page, size, total };
}

function listUsers() {
  return users.map(sanitizeUser);
}

function canTransitionSession(currentStatus, nextStatus) {
  const transitions = {
    pendente_agendamento: ["pre_agendada", "confirmada"],
    pre_agendada: ["confirmada", "remarcar", "concluida"],
    confirmada: ["remarcar", "concluida"],
    remarcar: ["pre_agendada", "confirmada"]
  };

  return transitions[currentStatus]?.includes(nextStatus) || false;
}

function updateSessionStatus(sessionId, status, scheduledAt) {
  const session = getSessionById(sessionId);

  if (!session) {
    return null;
  }

  if (status === "cancelada") {
    return { conflict: "Status cancelada e reservado ao sistema." };
  }

  if (!canTransitionSession(session.status, status)) {
    return { conflict: "Transicao de status invalida para a sessao." };
  }

  const requiresScheduledAt = ["pre_agendada", "confirmada", "concluida"].includes(status);

  if (requiresScheduledAt && !scheduledAt) {
    return { validation: [{ field: "scheduledAt", message: "scheduledAt e obrigatorio para este status." }] };
  }

  const timestamp = nowIso();
  session.status = status;
  session.scheduledAt = status === "remarcar" ? null : scheduledAt || null;
  session.updatedAt = timestamp;

  const patient = updatePatientStatusFromSessions(session.patientId);
  if (patient) {
    patient.updatedAt = timestamp;
  }

  return session;
}

function seedUsers() {
  if (users.length > 0) {
    return;
  }

  createUser({
    nome: "Administrador LaserFlow",
    login: "admin",
    senha: "admin12345",
    perfil: "administrador"
  });

  createUser({
    nome: "Medico LaserFlow",
    login: "medico",
    senha: "medico12345",
    perfil: "medico"
  });

  createUser({
    nome: "Secretaria LaserFlow",
    login: "secretaria",
    senha: "secretaria12345",
    perfil: "secretaria"
  });
}

seedUsers();

module.exports = {
  USER_ROLES,
  PATIENT_STATUSES,
  SESSION_STATUSES,
  createPatient,
  createUser,
  findUserByLogin,
  findUserByToken,
  getPatientById,
  getPatientDetails,
  getPatientSessions,
  getSessionById,
  issueToken,
  listPatients,
  listUsers,
  registerDesistance,
  sanitizeUser,
  updateSessionStatus
};
