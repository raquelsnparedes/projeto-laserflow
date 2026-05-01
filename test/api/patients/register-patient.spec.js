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

describe("User Story #9 - Criacao automatica de tres sessoes", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("[#50] cadastra paciente com criacao automatica de tres sessoes", async () => {
    const auth = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const payload = {
      nome: "Maria Silva",
      telefone: "11987654321",
      motivoIndicacao: "Tratamento de cicatriz pos-operatoria"
    };

    const response = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${auth.accessToken}`)
      .send(payload);

    expect(response.status).to.equal(201);
    expect(response.body).to.include({
      nome: payload.nome,
      telefone: payload.telefone,
      motivoIndicacao: payload.motivoIndicacao,
      status: "indicada",
      indicadaPor: auth.user.id
    });
    expect(response.body).to.have.property("id").that.is.a("string");
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
    expect(response.body).to.have.property("sessions").that.is.an("array").with.lengthOf(3);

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

  it("[#51] inicia as tres sessoes com status pendente_agendamento", async () => {
    const auth = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const response = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${auth.accessToken}`)
      .send({
        nome: "Ana Costa",
        telefone: "21999887766",
        motivoIndicacao: "Tratamento de melasma"
      });

    expect(response.status).to.equal(201);
    expect(response.body).to.include({
      status: "indicada"
    });
    expect(response.body.sessions).to.deep.include.members([
      {
        id: response.body.sessions[0].id,
        patientId: response.body.id,
        ordem: 1,
        status: "pendente_agendamento",
        scheduledAt: null,
        createdAt: response.body.sessions[0].createdAt,
        updatedAt: response.body.sessions[0].updatedAt
      },
      {
        id: response.body.sessions[1].id,
        patientId: response.body.id,
        ordem: 2,
        status: "pendente_agendamento",
        scheduledAt: null,
        createdAt: response.body.sessions[1].createdAt,
        updatedAt: response.body.sessions[1].updatedAt
      },
      {
        id: response.body.sessions[2].id,
        patientId: response.body.id,
        ordem: 3,
        status: "pendente_agendamento",
        scheduledAt: null,
        createdAt: response.body.sessions[2].createdAt,
        updatedAt: response.body.sessions[2].updatedAt
      }
    ]);
  });

  it("[#52] consulta detalhes da paciente e valida o vinculo das tres sessoes geradas", async () => {
    const auth = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const payload = {
      nome: "Maria Silva",
      telefone: "11987654321",
      motivoIndicacao: "Tratamento de cicatriz pos-operatoria"
    };

    const createResponse = await request(app)
      .post("/api/patients")
      .set("Authorization", `Bearer ${auth.accessToken}`)
      .send(payload);

    expect(createResponse.status).to.equal(201);

    const response = await request(app)
      .get(`/api/patients/${createResponse.body.id}`)
      .set("Authorization", `Bearer ${auth.accessToken}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      id: createResponse.body.id,
      nome: payload.nome,
      telefone: payload.telefone,
      motivoIndicacao: payload.motivoIndicacao,
      status: "indicada",
      indicadaPor: auth.user.id
    });
    expect(response.body).to.have.property("createdAt").that.is.a("string");
    expect(response.body).to.have.property("updatedAt").that.is.a("string");
    expect(response.body.sessions).to.be.an("array").with.lengthOf(3);

    response.body.sessions.forEach((session, index) => {
      expect(session).to.include({
        patientId: createResponse.body.id,
        ordem: index + 1,
        status: "pendente_agendamento",
        scheduledAt: null
      });
      expect(session).to.have.property("id").that.is.a("string");
      expect(session).to.have.property("createdAt").that.is.a("string");
      expect(session).to.have.property("updatedAt").that.is.a("string");
    });
  });
});
