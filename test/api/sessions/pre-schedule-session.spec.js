const request = require("supertest");
const { expect } = require("chai");
const { loadFreshApp } = require("../../helpers/loadFreshApp");

async function loginAs(app, credentials) {
  const response = await request(app)
    .post("/api/auth/login")
    .send(credentials);

  expect(response.status).to.equal(200);
  expect(response.body).to.have.property("accessToken").that.is.a("string");

  return response.body;
}

async function createPatientAsDoctor(app, overrides = {}) {
  const doctorAuth = await loginAs(app, {
    login: "medico",
    senha: "medico12345"
  });

  const response = await request(app)
    .post("/api/patients")
    .set("Authorization", `Bearer ${doctorAuth.accessToken}`)
    .send({
      nome: "Paciente Pre-Agendamento",
      telefone: "11988887777",
      motivoIndicacao: "Acompanhamento inicial",
      ...overrides
    });

  expect(response.status).to.equal(201);

  return {
    doctorAuth,
    patient: response.body
  };
}

async function patchSessionStatus(app, accessToken, sessionId, payload) {
  return request(app)
    .patch(`/api/sessions/${sessionId}/status`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(payload);
}

describe("User Story #13 - Pre-agendamento de sessao", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("[#69] registra sessao pendente como pre_agendada com data valida", async () => {
    const { patient } = await createPatientAsDoctor(app);
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });
    const scheduledAt = "2026-05-02T14:00:00Z";

    const response = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[0].id, {
      status: "pre_agendada",
      scheduledAt
    });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.sessions[0].id,
      patientId: patient.id,
      ordem: 1,
      status: "pre_agendada",
      scheduledAt
    });
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
  });

  it("[#70] registra sessao em remarcar como pre_agendada com nova data", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Paciente Remarcar",
      telefone: "21977776666"
    });
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });
    const originalDate = "2026-05-04T09:00:00Z";
    const rescheduledDate = "2026-05-06T09:30:00Z";

    const confirmResponse = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[1].id, {
      status: "confirmada",
      scheduledAt: originalDate
    });

    expect(confirmResponse.status).to.equal(200);

    const remarcarResponse = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[1].id, {
      status: "remarcar"
    });

    expect(remarcarResponse.status).to.equal(200);
    expect(remarcarResponse.body).to.include({
      id: patient.sessions[1].id,
      status: "remarcar",
      scheduledAt: null
    });

    const response = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[1].id, {
      status: "pre_agendada",
      scheduledAt: rescheduledDate
    });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.sessions[1].id,
      patientId: patient.id,
      ordem: 2,
      status: "pre_agendada",
      scheduledAt: rescheduledDate
    });
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
  });

  it("[#71] rejeita pre_agendamento sem data", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Paciente Sem Data",
      telefone: "31966665555"
    });
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[0].id, {
      status: "pre_agendada"
    });

    expect(response.status).to.equal(400);
    expect(response.body).to.include({
      message: "Dados invalidos.",
      code: "VALIDATION_ERROR"
    });
    expect(response.body.fieldErrors).to.deep.equal([
      {
        field: "scheduledAt",
        message: "scheduledAt e obrigatorio para este status."
      }
    ]);
  });

  it("[#72] impede pre_agendamento com transicao de status invalida", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Paciente Concluida",
      telefone: "41955554444"
    });
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });
    const concludedAt = "2026-05-02T14:00:00Z";

    const confirmResponse = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[0].id, {
      status: "confirmada",
      scheduledAt: concludedAt
    });

    expect(confirmResponse.status).to.equal(200);

    const concludeResponse = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[0].id, {
      status: "concluida",
      scheduledAt: concludedAt
    });

    expect(concludeResponse.status).to.equal(200);

    const response = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[0].id, {
      status: "pre_agendada",
      scheduledAt: "2026-05-10T14:00:00Z"
    });

    expect(response.status).to.equal(409);
    expect(response.body).to.deep.equal({
      message: "Transicao de status invalida para a sessao.",
      code: "INVALID_SESSION_TRANSITION"
    });
  });

  it("[#73] rejeita pre_agendamento para usuario sem perfil secretaria", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Paciente Sem Permissao",
      telefone: "51944443333"
    });
    const doctorAuth = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const response = await patchSessionStatus(app, doctorAuth.accessToken, patient.sessions[0].id, {
      status: "pre_agendada",
      scheduledAt: "2026-05-02T14:00:00Z"
    });

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });

  it("[#74] confirma persistencia da data apos o pre_agendamento", async () => {
    const { patient } = await createPatientAsDoctor(app, {
      nome: "Paciente Persistencia",
      telefone: "61933332222"
    });
    const secretaryAuth = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });
    const scheduledAt = "2026-05-02T14:00:00Z";

    const patchResponse = await patchSessionStatus(app, secretaryAuth.accessToken, patient.sessions[0].id, {
      status: "pre_agendada",
      scheduledAt
    });

    expect(patchResponse.status).to.equal(200);

    const response = await request(app)
      .get(`/api/sessions/${patient.sessions[0].id}`)
      .set("Authorization", `Bearer ${secretaryAuth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.sessions[0].id,
      patientId: patient.id,
      ordem: 1,
      status: "pre_agendada",
      scheduledAt
    });
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
  });
});
