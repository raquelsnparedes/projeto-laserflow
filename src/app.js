const path = require("path");
const express = require("express");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("../docs/swagger.json");
const {
  USER_ROLES,
  PATIENT_STATUSES,
  createPatient,
  createUser,
  findUserByLogin,
  findUserByToken,
  getPatientDetails,
  getPatientSessions,
  getSessionById,
  issueToken,
  listPatients,
  listUsers,
  registerDesistance,
  sanitizeUser,
  updateSessionStatus
} = require("./data/store");

const app = express();
const publicDir = path.join(__dirname, "../public");

app.use(express.json());
app.use(express.static(publicDir));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.get("/docs.json", (_req, res) => {
  res.status(200).json(swaggerDocument);
});

function createError(status, message, extras = {}) {
  const error = new Error(message);
  error.status = status;
  Object.assign(error, extras);
  return error;
}

function sendValidationError(res, fieldErrors) {
  return res.status(400).json({
    message: "Dados invalidos.",
    code: "VALIDATION_ERROR",
    fieldErrors
  });
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateLength(field, value, min, max, fieldErrors) {
  if (!isNonEmptyString(value)) {
    fieldErrors.push({ field, message: "Campo obrigatorio." });
    return;
  }

  if (value.trim().length < min || value.trim().length > max) {
    fieldErrors.push({
      field,
      message: `Campo deve ter entre ${min} e ${max} caracteres.`
    });
  }
}

function validateDateTime(field, value, fieldErrors) {
  if (!isNonEmptyString(value) || Number.isNaN(Date.parse(value))) {
    fieldErrors.push({ field, message: "Data/hora invalida." });
  }
}

function authRequired(req, _res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return next(createError(401, "Usuario nao autenticado.", { code: "UNAUTHORIZED" }));
  }

  const token = header.slice("Bearer ".length).trim();
  const user = findUserByToken(token);

  if (!user) {
    return next(createError(401, "Usuario nao autenticado.", { code: "UNAUTHORIZED" }));
  }

  req.user = user;
  return next();
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.perfil)) {
      return next(createError(403, "Usuario sem permissao para executar a operacao.", { code: "FORBIDDEN" }));
    }

    return next();
  };
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/login", (req, res, next) => {
  const { login, senha } = req.body || {};
  const fieldErrors = [];

  if (!isNonEmptyString(login)) {
    fieldErrors.push({ field: "login", message: "Campo obrigatorio." });
  }

  if (!isNonEmptyString(senha)) {
    fieldErrors.push({ field: "senha", message: "Campo obrigatorio." });
  }

  if (fieldErrors.length > 0) {
    return sendValidationError(res, fieldErrors);
  }

  const user = findUserByLogin(login);

  if (!user || user.senha !== senha) {
    return next(createError(401, "Credenciais invalidas.", { code: "UNAUTHORIZED" }));
  }

  return res.status(200).json(issueToken(user));
});

app.get("/api/auth/me", authRequired, (req, res) => {
  res.status(200).json(req.user);
});

app.post("/api/users", authRequired, requireRole("administrador"), (req, res, next) => {
  const { nome, login, senha, perfil } = req.body || {};
  const fieldErrors = [];

  validateLength("nome", nome, 3, 120, fieldErrors);
  validateLength("login", login, 3, 60, fieldErrors);
  validateLength("senha", senha, 8, 255, fieldErrors);

  if (!USER_ROLES.includes(perfil)) {
    fieldErrors.push({ field: "perfil", message: "Perfil invalido." });
  }

  if (fieldErrors.length > 0) {
    return sendValidationError(res, fieldErrors);
  }

  if (findUserByLogin(login)) {
    return res.status(409).json({
      message: "Login ja cadastrado.",
      code: "USER_LOGIN_CONFLICT"
    });
  }

  const user = createUser({
    nome: nome.trim(),
    login: login.trim(),
    senha,
    perfil
  });

  return res.status(201).json(user);
});

app.get("/api/users", authRequired, requireRole("administrador"), (_req, res) => {
  res.status(200).json(listUsers());
});

app.post("/api/patients", authRequired, requireRole("medico"), (req, res) => {
  const { nome, telefone, motivoIndicacao } = req.body || {};
  const fieldErrors = [];

  validateLength("nome", nome, 3, 120, fieldErrors);
  validateLength("telefone", telefone, 8, 20, fieldErrors);
  validateLength("motivoIndicacao", motivoIndicacao, 3, 500, fieldErrors);

  if (fieldErrors.length > 0) {
    return sendValidationError(res, fieldErrors);
  }

  const patient = createPatient({
    nome: nome.trim(),
    telefone: telefone.trim(),
    motivoIndicacao: motivoIndicacao.trim(),
    indicadaPor: req.user.id
  });

  return res.status(201).json(patient);
});

app.get("/api/patients", authRequired, requireRole("secretaria"), (req, res) => {
  const fieldErrors = [];
  const page = req.query.page ? Number(req.query.page) : 1;
  const size = req.query.size ? Number(req.query.size) : 20;

  if (req.query.status && !PATIENT_STATUSES.includes(req.query.status)) {
    fieldErrors.push({ field: "status", message: "Status invalido." });
  }

  if (!Number.isInteger(page) || page < 1) {
    fieldErrors.push({ field: "page", message: "Pagina invalida." });
  }

  if (!Number.isInteger(size) || size < 1 || size > 100) {
    fieldErrors.push({ field: "size", message: "Tamanho de pagina invalido." });
  }

  if (fieldErrors.length > 0) {
    return sendValidationError(res, fieldErrors);
  }

  return res.status(200).json(
    listPatients({
      status: req.query.status,
      nome: req.query.nome,
      telefone: req.query.telefone,
      page,
      size
    })
  );
});

app.get("/api/patients/:patientId", authRequired, (req, res, next) => {
  const patient = getPatientDetails(req.params.patientId);

  if (!patient) {
    return next(createError(404, "Paciente nao encontrada.", { code: "NOT_FOUND" }));
  }

  return res.status(200).json(patient);
});

app.post(
  "/api/patients/:patientId/desistance",
  authRequired,
  requireRole("secretaria"),
  (req, res, next) => {
    const { motivo } = req.body || {};
    const fieldErrors = [];

    if (motivo !== undefined && (!isNonEmptyString(motivo) || motivo.trim().length > 500)) {
      fieldErrors.push({ field: "motivo", message: "Motivo deve ter no maximo 500 caracteres." });
    }

    if (fieldErrors.length > 0) {
      return sendValidationError(res, fieldErrors);
    }

    const result = registerDesistance(req.params.patientId, motivo?.trim());

    if (!result) {
      return next(createError(404, "Paciente nao encontrada.", { code: "NOT_FOUND" }));
    }

    if (result.conflict) {
      return res.status(409).json({
        message: result.conflict,
        code: "INVALID_PATIENT_STATE"
      });
    }

    return res.status(200).json(result);
  }
);

app.get("/api/patients/:patientId/sessions", authRequired, (req, res, next) => {
  const patient = getPatientDetails(req.params.patientId);

  if (!patient) {
    return next(createError(404, "Paciente nao encontrada.", { code: "NOT_FOUND" }));
  }

  return res.status(200).json(getPatientSessions(req.params.patientId));
});

app.get("/api/sessions/:sessionId", authRequired, (req, res, next) => {
  const session = getSessionById(req.params.sessionId);

  if (!session) {
    return next(createError(404, "Sessao nao encontrada.", { code: "NOT_FOUND" }));
  }

  return res.status(200).json(session);
});

app.patch("/api/sessions/:sessionId/status", authRequired, requireRole("secretaria"), (req, res, next) => {
  const { status, scheduledAt } = req.body || {};
  const fieldErrors = [];
  const allowedStatuses = ["pre_agendada", "confirmada", "remarcar", "concluida"];

  if (!allowedStatuses.includes(status)) {
    fieldErrors.push({ field: "status", message: "Status invalido." });
  }

  if (scheduledAt !== undefined && scheduledAt !== null) {
    validateDateTime("scheduledAt", scheduledAt, fieldErrors);
  }

  if (fieldErrors.length > 0) {
    return sendValidationError(res, fieldErrors);
  }

  const result = updateSessionStatus(req.params.sessionId, status, scheduledAt ?? null);

  if (!result) {
    return next(createError(404, "Sessao nao encontrada.", { code: "NOT_FOUND" }));
  }

  if (result.validation) {
    return sendValidationError(res, result.validation);
  }

  if (result.conflict) {
    return res.status(409).json({
      message: result.conflict,
      code: "INVALID_SESSION_TRANSITION"
    });
  }

  return res.status(200).json(result);
});

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path === "/docs.json") {
    return next();
  }

  return res.sendFile(path.join(publicDir, "index.html"));
});

app.use((req, _res, next) => {
  next(createError(404, "Recurso nao encontrado.", { code: "NOT_FOUND" }));
});

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  res.status(status).json({
    message: error.message || "Erro interno do servidor.",
    code: error.code || "INTERNAL_SERVER_ERROR",
    details: error.details
  });
});

module.exports = app;
