# Slurp mode: accept exactly one complete response, never an error document.
def nonblank: type == "string" and test("\\S");
def displayable_alert:
  type == "object" and any(.title, .headline, .message, .text;
    nonblank or (type == "object" and any(.title, .text; nonblank)));

if length != 1 then error("Expected one Alertswiss JSON document")
elif (.[0] | type) != "object" then error("Expected an Alertswiss object")
elif (.[0].alerts | type) != "array" then error("Missing or invalid Alertswiss alerts array")
elif (.[0].alerts | all(.[]; displayable_alert) | not)
  then error("Alertswiss alerts array contains an invalid alert")
else {alerts: .[0].alerts}
end
