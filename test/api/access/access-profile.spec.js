const request = require("supertest");
const { expect } = require("chai");
const { loadFreshApp } = require("../../helpers/loadFreshApp");

const patientPayload = {
  nome: "Maria da Silva",
  telefone: "11999998888",
  motivoIndicacao: "Tratamento de melasma"
};

const schedulePayload = {
  status: "confirmada",
  scheduledAt: "2026-05-02T14:00:00Z"
};

const desistancePayload = {
  motivo: "Paciente desistiu do tratamento por decisao propria"
};

async function loginAs(app, credentials) {
  const response = await request(app)
    .post("/api/auth/login")
    .send(credentials);

  expect(response.status).to.equal(200);
  expect(response.body).to.have.property("accessToken").that.is.a("string");

  return response.body.accessToken;
}

async function createPatientAsDoctor(app) {
  const doctorToken = await loginAs(app, {
    login: "medico",
    senha: "medico12345"
  });

  const response = await request(app)
    .post("/api/patients")
    .set("Authorization", `Bearer ${doctorToken}`)
    .send(patientPayload);

  expect(response.status).to.equal(201);

  return {
    doctorToken,
    patient: response.body
  };
}

describe("User Story #7 - Controle de perfil de acesso", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("[#39] permite que medico registre paciente indicada", async () => {
    const doctorToken = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const response = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${doctorToken}`)
      .send(patientPayload);

    expect(response.status).to.equal(201);
    expect(response.body).to.include({
      nome: patientPayload.nome,
      telefone: patientPayload.telefone,
      motivoIndicacao: patientPayload.motivoIndicacao,
      status: "indicada"
    });
    expect(response.body).to.have.property("id").that.is.a("string");
    expect(response.body).to.have.property("indicadaPor").that.is.a("string");
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
    expect(response.body.sessions).to.be.an("array").with.lengthOf(3);

    response.body.sessions.forEach((session, index) => {
      expect(session).to.include({
        patientId: response.body.id,
        ordem: index + 1,
        status: "pendente_agendamento",
        scheduledAt: null
      });
      expect(session).to.have.property("id").that.is.a("string");
      expect(session).to.have.property("createdAt").that.is.a("string");
      expect(session).to.have.property("updatedAt").that.is.a("string");
    });
  });

  it("[#40] impede que secretaria registre paciente indicada", async () => {
    const secretaryToken = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${secretaryToken}`)
      .send(patientPayload);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });

  it("[#41] permite que secretaria gerencie sessao alterando status operacional", async () => {
    const { patient } = await createPatientAsDoctor(app);
    const secretaryToken = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .patch(`/api/sessions/${patient.sessions[0].id}/status`)
      .set("Authorization", `Bearer ${secretaryToken}`)
      .send(schedulePayload);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.sessions[0].id,
      patientId: patient.id,
      ordem: 1,
      status: schedulePayload.status,
      scheduledAt: schedulePayload.scheduledAt
    });
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
  });

  it("[#42] impede que medico gerencie sessao", async () => {
    const { doctorToken, patient } = await createPatientAsDoctor(app);

    const response = await request(app)
      .patch(`/api/sessions/${patient.sessions[0].id}/status`)
      .set("Authorization", `Bearer ${doctorToken}`)
      .send(schedulePayload);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });

  it("[#43] permite que secretaria registre desistencia da paciente", async () => {
    const { patient } = await createPatientAsDoctor(app);
    const secretaryToken = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .post(`/api/patients/${patient.id}/desistance`)
      .set("Authorization", `Bearer ${secretaryToken}`)
      .send(desistancePayload);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: patient.id,
      nome: patientPayload.nome,
      telefone: patientPayload.telefone,
      motivoIndicacao: patientPayload.motivoIndicacao,
      status: "desistente",
      motivoDesistencia: desistancePayload.motivo
    });
    expect(response.body.sessions).to.be.an("array").with.lengthOf(3);
    response.body.sessions.forEach((session) => {
      expect(session.status).to.be.oneOf(["cancelada", "concluida"]);
    });
  });

  it("[#44] impede que medico registre desistencia da paciente", async () => {
    const { doctorToken, patient } = await createPatientAsDoctor(app);

    const response = await request(app)
      .post(`/api/patients/${patient.id}/desistance`)
      .set("Authorization", `Bearer ${doctorToken}`)
      .send(desistancePayload);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });
});
