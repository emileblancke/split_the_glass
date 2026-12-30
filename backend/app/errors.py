from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

_BY_FIELD = {
    "name": "Vul een naam van 1 tot 40 tekens in.",
    "email": "Vul een geldig e-mailadres in.",
    "password": "Kies een wachtwoord van minstens 8 tekens.",
    "brand": "Vul een biermerk van 1 tot 40 tekens in.",
}


def explain_in_dutch(app: FastAPI) -> None:
    """De app toont `detail` letterlijk, dus dat moet een leesbare zin zijn."""

    @app.exception_handler(RequestValidationError)
    async def invalid(_request: Request, error: RequestValidationError) -> JSONResponse:
        field = str(error.errors()[0]["loc"][-1]) if error.errors() else ""
        message = _BY_FIELD.get(field, "Deze gegevens kloppen niet.")
        return JSONResponse({"detail": message}, status_code=422)
