/**
 * Modal #m-sesq: pregunta en una sesión de la Agenda (knet-frontend#71). Su contenido lo genera el motor (openQuestion).
 */
export default function QuestionModal() {
  return (
    <div className="modal" id="m-sesq" role="dialog" aria-modal="true" aria-labelledby="sqTitle" hidden>
      <div className="modal-card glass-deep sq-card" id="sqBody" />
    </div>
  );
}
