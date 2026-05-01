const request = require("supertest");
const { expect } = require("chai");
const { loadFreshApp } = require("../../helpers/loadFreshApp");

async function loginAs(app, credentials) {
  const response = await request(app)
    .post("/api/auth/login")
    .send(credentials);

  expect(response.status).to.equal(200);
  expect(response.body).to.have.property("accessToken").that.is.a("string");

  return response.body.accessToken;
}

describe("User Story #6 - Login no sistema", () => {
  let app;

  beforeEach(() => {
    app = loadFreshApp();
  });

  it("realiza login com credenciais validas de administrador", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        login: "admin",
        senha: "admin12345"
      });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      tokenType: "Bearer",
      expiresIn: 3600
    });
    expect(response.body).to.have.property("accessToken").that.is.a("string");
    expect(response.body.user).to.include({
      nome: "Administrador LaserFlow",
      login: "admin",
      perfil: "administrador"
    });
    expect(response.body.user).to.have.property("id").that.is.a("string");
    expect(response.body.user).to.have.property("createdAt").that.is.a("string");
  });

  it("realiza login com credenciais validas de medico", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        login: "medico",
        senha: "medico12345"
      });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      tokenType: "Bearer",
      expiresIn: 3600
    });
    expect(response.body).to.have.property("accessToken").that.is.a("string");
    expect(response.body.user).to.include({
      nome: "Medico LaserFlow",
      login: "medico",
      perfil: "medico"
    });
    expect(response.body.user).to.have.property("id").that.is.a("string");
    expect(response.body.user).to.have.property("createdAt").that.is.a("string");
  });

  it("realiza login com credenciais validas de secretaria", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        login: "secretaria",
        senha: "secretaria12345"
      });

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      tokenType: "Bearer",
      expiresIn: 3600
    });
    expect(response.body).to.have.property("accessToken").that.is.a("string");
    expect(response.body.user).to.include({
      nome: "Secretaria LaserFlow",
      login: "secretaria",
      perfil: "secretaria"
    });
    expect(response.body.user).to.have.property("id").that.is.a("string");
    expect(response.body.user).to.have.property("createdAt").that.is.a("string");
  });

  it("impede login com senha invalida", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        login: "admin",
        senha: "senha-invalida"
      });

    expect(response.status).to.equal(401);
    expect(response.body).to.deep.equal({
      message: "Credenciais invalidas.",
      code: "UNAUTHORIZED"
    });
  });

  it("retorna usuario autenticado apos login", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.include({
      nome: "Administrador LaserFlow",
      login: "admin",
      perfil: "administrador"
    });
    expect(response.body).to.have.property("id").that.is.a("string");
    expect(response.body).to.have.property("createdAt").that.is.a("string");
  });

  it("impede acesso ao endpoint autenticado sem token", async () => {
    const response = await request(app)
      .get("/api/auth/me");

    expect(response.status).to.equal(401);
    expect(response.body).to.deep.equal({
      message: "Usuario nao autenticado.",
      code: "UNAUTHORIZED"
    });
  });

  it("permite acesso do administrador a funcionalidade restrita ao seu perfil", async () => {
    const token = await loginAs(app, {
      login: "admin",
      senha: "admin12345"
    });

    const response = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).to.equal(200);
    expect(response.body).to.be.an("array").with.length.greaterThanOrEqual(3);
    expect(response.body).to.deep.include({
      id: response.body.find((user) => user.login === "admin").id,
      nome: "Administrador LaserFlow",
      login: "admin",
      perfil: "administrador",
      createdAt: response.body.find((user) => user.login === "admin").createdAt
    });
  });

  it("impede acesso de medico a funcionalidade exclusiva de administrador", async () => {
    const token = await loginAs(app, {
      login: "medico",
      senha: "medico12345"
    });

    const response = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });

  it("impede acesso de secretaria a funcionalidade exclusiva de administrador", async () => {
    const token = await loginAs(app, {
      login: "secretaria",
      senha: "secretaria12345"
    });

    const response = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).to.equal(403);
    expect(response.body).to.deep.equal({
      message: "Usuario sem permissao para executar a operacao.",
      code: "FORBIDDEN"
    });
  });
});
